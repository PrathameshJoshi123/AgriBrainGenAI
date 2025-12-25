import { AlphaType, ColorType, Skia } from "@shopify/react-native-skia";
import { useResizePlugin } from "@vuduc4793/vision-camera-resize-plugin";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
import {
  Alert,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useTensorflowModel } from "react-native-fast-tflite";
import { runOnJS } from "react-native-reanimated";
import {
  Camera,
  useCameraDevice,
  useFrameProcessor,
} from "react-native-vision-camera";

// Labels for YOLOv8 classification model (order matters - matches model output)
const LABELS = [
  "Tomato___Bacterial_spot",
  "Tomato___Early_blight",
  "Tomato___Late_blight",
  "Tomato___Leaf_Mold",
  "Tomato___Septoria_leaf_spot",
  "Tomato___Spider_mites_Two_spotted_spider_mite",
  "Tomato___Target_Spot",
  "Tomato___Tomato_Yellow_Leaf_Curl_Virus",
  "Tomato___Tomato_mosaic_virus",
  "Tomato___healthy",
];



export default function ScanScreen() {
  const [hasPermission, setHasPermission] = useState(false);
  const [prediction, setPrediction] = useState<string>("");
  const [confidence, setConfidence] = useState<number>(0);
  const [isActive, setIsActive] = useState(true);
  const [scanMode, setScanMode] = useState<"selection" | "camera" | null>(
    "selection"
  );
  const router = useRouter();

  // Performance optimization refs
  const lastInferenceTime = useRef(0);
  const isProcessing = useRef(false);

  // Get the back camera device
  const device = useCameraDevice("back");

  // Load YOLOv11 TFLite model from assets
  const model = useTensorflowModel(require("../assets/models/model.tflite"));

  // Initialize resize plugin
  const { resize } = useResizePlugin();

  // Open live camera
  const openLiveCamera = async () => {
    const cameraPermission = await Camera.requestCameraPermission();
    setHasPermission(cameraPermission === "granted");

    if (cameraPermission === "granted") {
      setScanMode("camera");
      setIsActive(true);
    } else {
      Alert.alert(
        "Camera Permission",
        "Camera permission is required to use this feature.",
        [{ text: "OK" }]
      );
    }
  };

  /**
   * JS-thread inference function
   *
   * CRITICAL: This runs on the JS thread because model.runSync() is NOT available
   * in worklets. The frameProcessor extracts pixels and sends them here via runOnJS.
   *
   * @param pixelData - Float32Array containing 224x224 RGB pixels from camera
   */
  const performInference = useCallback(
    (pixelData: Float32Array) => {
      // Prevent concurrent inference calls
      if (isProcessing.current) return;
      if (!model || model.state !== "loaded") return;

      try {
        isProcessing.current = true;

        // We keep the data in NHWC layout ([H, W, C]) as produced by the
        // resize plugin and pass it directly to the model. The Python
        // training pipeline used cv2.resize (NHWC), so feeding NHWC here
        // matches the training preprocessing and avoids scrambled pixels.
        // Input: Float32Array with shape [1, 224, 224, 3] (NHWC format)
        const output = model.model.runSync([pixelData]);

        // Output: Softmax probabilities [p1, p2, ..., p10]
        // Find the class with highest probability
        let maxConfidence = 0;
        let maxIndex = 0;

        for (let i = 0; i < output[0].length; i++) {
          const currentConfidence = Number(output[0][i]);
          if (currentConfidence > maxConfidence) {
            maxConfidence = currentConfidence;
            maxIndex = i;
          }
        }

        const confidencePercent = maxConfidence * 100;

        // Update state if confidence > 40%
        if (confidencePercent > 40) {
          const label = LABELS[maxIndex] || "Unknown";
          setPrediction(label);
          setConfidence(confidencePercent);
        }
      } catch (error) {
        console.error("Inference error:", error);
      } finally {
        isProcessing.current = false;
      }
    },
    [model]
  );

  /**
   * Frame processor (runs as Worklet on camera thread)
   *
   * CONSTRAINT: Cannot call model.runSync() here - it's not available in worklets!
   *
   * This function:
   * 1. Throttles to 2 FPS (runs every 500ms)
   * 2. Resizes frame to 224x224 RGB float32
   * 3. Sends pixel data to JS thread via runOnJS
   */
  const frameProcessor = useFrameProcessor(
    (frame) => {
      "worklet";

      if (!model || model.state !== "loaded") {
        return;
      }

      // Throttle to 2 FPS (500ms intervals) to prevent UI freezing
      const now = Date.now();
      if (now - lastInferenceTime.current < 500) {
        return;
      }
      lastInferenceTime.current = now;

      // Skip if already processing
      if (isProcessing.current) {
        return;
      }

      try {
        // Resize frame to 224x224 RGB float32 (NHWC layout)
        // This is the ONLY operation we can do in the worklet
        const resizedData = resize(frame, {
          scale: {
            width: 224,
            height: 224,
          },
          pixelFormat: "rgb",
          dataType: "float32", // Already normalized to [0, 1]
        });

        // Send pixel data to JS thread for inference
        // CRITICAL: We CANNOT run model.runSync here (worklet limitation)
        // Note: Data is in NHWC format (H,W,C) and will be passed directly
        // to the model on the JS thread to match the Python preprocessing.
        runOnJS(performInference)(resizedData);
      } catch (error: any) {
        console.error("Frame processing error:", error.message);
      }
    },
    [model, performInference]
  );

  // Pick image from gallery
  const pickImage = async () => {
    try {
      // Request media library permissions
      const { status } =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (status !== "granted") {
        Alert.alert(
          "Permission Required",
          "Please grant media library permissions to pick images.",
          [{ text: "OK" }]
        );
        return;
      }

      // Launch image picker
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });

      if (!result.canceled && result.assets[0]) {
        // Process the picked image
        await processImage(result.assets[0].uri);
      }
    } catch (error) {
      console.error("Error picking image:", error);
      Alert.alert("Error", "Failed to pick image from gallery.");
    }
  };

  // Process static image from gallery
  const processImage = async (imageUri: string) => {
    try {
      if (!model || model.state !== "loaded") {
        Alert.alert("Error", "Model is not loaded yet.");
        return;
      }

      console.log("Processing gallery image:", imageUri);

      // Handle Android content:// URIs by copying to app storage
      // Use documentDirectory (typed) instead of cacheDirectory to satisfy TS/ESLint
      let localUri = imageUri;
      if (imageUri.startsWith("content://")) {
        const filename = imageUri.split("/").pop() || "temp_image.jpg";
        // Some Expo/FileSystem typings may not expose documentDirectory/cacheDirectory
        // Use a safe cast fallback to access the runtime values without TS errors
        const fsAny = FileSystem as any;
        const baseDir = fsAny.documentDirectory || fsAny.cacheDirectory || "";
        localUri = baseDir + filename;
        await FileSystem.copyAsync({
          from: imageUri,
          to: localUri,
        });
        console.log("Copied to app directory:", localUri);
      }

      // Read image as base64
      // Some Expo/FileSystem typings may not expose EncodingType; use a safe any-cast
      const fsAny = FileSystem as any;
      const encodingBase64 = fsAny.EncodingType?.Base64 ?? "base64";
      const base64 = await FileSystem.readAsStringAsync(localUri, {
        encoding: encodingBase64,
      });

      // Decode using Skia (proper JPEG/PNG decoder)
      const imageData = Skia.Data.fromBase64(base64);
      const image = Skia.Image.MakeImageFromEncoded(imageData);

      if (!image) {
        throw new Error("Failed to decode image with Skia");
      }

      console.log(`Original image size: ${image.width()}x${image.height()}`);

      // Create 224x224 surface for resizing
      const surface = Skia.Surface.Make(224, 224);
      if (!surface) {
        throw new Error("Failed to create Skia surface");
      }

      const canvas = surface.getCanvas();
      const paint = Skia.Paint();
      paint.setAntiAlias(true);

      // Resize image to 224x224 (same as camera preprocessing)
      const src = Skia.XYWHRect(0, 0, image.width(), image.height());
      const dst = Skia.XYWHRect(0, 0, 224, 224);
      canvas.drawImageRect(image, src, dst, paint);

      // Read RGBA pixels (properly decoded, not file bytes!)
      const snapshot = surface.makeImageSnapshot();
      const pixels = snapshot.readPixels(0, 0, {
        width: 224,
        height: 224,
        colorType: ColorType.RGBA_8888,
        alphaType: AlphaType.Unpremul,
      });

      if (!pixels) {
        throw new Error("Failed to read pixels from Skia image");
      }

      console.log(`Read ${pixels.length} bytes (should be ${224 * 224 * 4})`);

      // Convert RGBA → RGB and normalize to [0, 1]
      // This matches camera preprocessing (NHWC)
      const rgb = new Float32Array(224 * 224 * 3);
      let rgbIdx = 0;

      for (let i = 0; i < pixels.length; i += 4) {
        rgb[rgbIdx++] = pixels[i] / 255.0; // R
        rgb[rgbIdx++] = pixels[i + 1] / 255.0; // G
        rgb[rgbIdx++] = pixels[i + 2] / 255.0; // B
        // Skip alpha channel (i + 3)
      }

      console.log(
        "Converted to RGB (NHWC), first 10 values:",
        rgb.slice(0, 10)
      );

      // Pass NHWC RGB data directly to the model to match cv2.resize output
      // Input shape expected here: [1, 224, 224, 3] (NHWC)
      const output = model.model.runSync([rgb]);

      console.log("YOLOv8 output probabilities:", output[0]);

      // Log all class probabilities for debugging
      console.log("Probabilities for all classes:");
      for (let i = 0; i < output[0].length; i++) {
        const prob = Number(output[0][i]);
        console.log(`  ${LABELS[i]}: ${(prob * 100).toFixed(2)}%`);
      }

      // Find the class with highest probability
      let maxConfidence = 0;
      let maxIndex = 0;

      for (let i = 0; i < output[0].length; i++) {
        const currentConfidence = Number(output[0][i]);
        if (currentConfidence > maxConfidence) {
          maxConfidence = currentConfidence;
          maxIndex = i;
        }
      }

      const confidencePercent = maxConfidence * 100;
      const detectedDisease = LABELS[maxIndex] || "Unknown";

      console.log(
        `Final prediction: ${detectedDisease} (${confidencePercent.toFixed(
          2
        )}%)`
      );

      // Navigate to result screen
      router.push({
        pathname: "/result",
        params: {
          disease: detectedDisease,
          confidence: confidencePercent.toFixed(1),
        },
      });
    } catch (error) {
      console.error("Error processing image:", error);
      Alert.alert(
        "Error",
        "Failed to process the image. Please try again.\n\n" +
          "Make sure @shopify/react-native-skia is installed:\n" +
          "npx expo install @shopify/react-native-skia"
      );
    }
  };

  // Show selection cards
  if (scanMode === "selection") {
    return (
      <View style={styles.selectionContainer}>
        <View style={styles.selectionContent}>
          <Text style={styles.selectionTitle}>Choose Scan Method</Text>
          <Text style={styles.selectionSubtitle}>
            How would you like to detect plant diseases?
          </Text>

          {/* Live Camera Card */}
          <TouchableOpacity style={styles.optionCard} onPress={openLiveCamera}>
            <View style={styles.cardIcon}>
              <Text style={styles.cardEmoji}>📹</Text>
            </View>
            <View style={styles.cardContent}>
              <Text style={styles.cardTitle}>Live Camera</Text>
              <Text style={styles.cardDescription}>
                Real-time detection using your camera
              </Text>
            </View>
            <Text style={styles.cardArrow}>›</Text>
          </TouchableOpacity>

          {/* Gallery Card */}
          <TouchableOpacity style={styles.optionCard} onPress={pickImage}>
            <View style={styles.cardIcon}>
              <Text style={styles.cardEmoji}>🖼️</Text>
            </View>
            <View style={styles.cardContent}>
              <Text style={styles.cardTitle}>Choose from Gallery</Text>
              <Text style={styles.cardDescription}>
                Upload an existing photo for analysis
              </Text>
            </View>
            <Text style={styles.cardArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Model loading state
  if (model.state === "loading") {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading model...</Text>
      </View>
    );
  }

  // Model error state
  if (model.state === "error") {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Failed to load model</Text>
        <Text style={styles.errorSubText}>{model.error?.message}</Text>
      </View>
    );
  }

  // Loading state
  if (!device) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>No camera device found</Text>
      </View>
    );
  }

  // Camera mode
  return (
    <View style={styles.container}>
      {/* Camera View */}
      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={isActive && hasPermission}
        frameProcessor={frameProcessor}
        pixelFormat="yuv"
      />

      {/* Prediction Overlay */}
      <View style={styles.overlay}>
        {/* Top Controls */}
        <View style={styles.topControls}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => setScanMode("selection")}
          >
            <Text style={styles.iconButtonText}>←</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => setIsActive(!isActive)}
          >
            <Text style={styles.iconButtonText}>{isActive ? "⏸" : "▶️"}</Text>
          </TouchableOpacity>
        </View>

        {/* Bottom Prediction Display */}
        <View style={styles.bottomOverlay}>
          {prediction ? (
            <>
              <Text style={styles.predictionLabel}>Detection</Text>
              <Text style={styles.predictionText}>
                {prediction.replace(/___/g, " - ").replace(/_/g, " ")}
              </Text>
              <Text style={styles.confidenceText}>
                Confidence: {confidence.toFixed(1)}%
              </Text>
            </>
          ) : (
            <Text style={styles.waitingText}>
              Point camera at a tomato plant leaf...
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
    justifyContent: "center",
    alignItems: "center",
  },
  selectionContainer: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  selectionContent: {
    flex: 1,
    padding: 20,
    paddingTop: Platform.OS === "ios" ? 60 : 40,
    justifyContent: "center",
  },
  selectionTitle: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#333",
    textAlign: "center",
    marginBottom: 12,
  },
  selectionSubtitle: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginBottom: 40,
  },
  optionCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  cardIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#f0fdf4",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  cardEmoji: {
    fontSize: 32,
  },
  cardContent: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 4,
  },
  cardDescription: {
    fontSize: 14,
    color: "#666",
  },
  cardArrow: {
    fontSize: 32,
    color: "#10b981",
    marginLeft: 8,
  },
  backButton: {
    marginTop: 32,
    alignItems: "center",
    padding: 12,
  },
  backButtonText: {
    fontSize: 16,
    color: "#10b981",
    fontWeight: "600",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "space-between",
  },
  topControls: {
    padding: 20,
    paddingTop: Platform.OS === "ios" ? 60 : 40,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  iconButton: {
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    borderRadius: 30,
    width: 60,
    height: 60,
    justifyContent: "center",
    alignItems: "center",
  },
  iconButtonText: {
    fontSize: 24,
    color: "#fff",
  },
  bottomOverlay: {
    backgroundColor: "rgba(0, 0, 0, 0.8)",
    padding: 20,
    paddingBottom: Platform.OS === "ios" ? 40 : 20,
    alignItems: "center",
  },
  predictionLabel: {
    fontSize: 14,
    color: "#888",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 8,
  },
  predictionText: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#fff",
    textAlign: "center",
    marginBottom: 8,
  },
  confidenceText: {
    fontSize: 16,
    color: "#4CAF50",
    marginBottom: 16,
  },
  waitingText: {
    fontSize: 16,
    color: "#aaa",
    textAlign: "center",
    marginBottom: 16,
  },
  button: {
    backgroundColor: "#2196F3",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 16,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  errorText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 8,
  },
  errorSubText: {
    color: "#aaa",
    fontSize: 14,
    textAlign: "center",
    marginTop: 8,
    paddingHorizontal: 20,
  },
  loadingText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "600",
  },
});