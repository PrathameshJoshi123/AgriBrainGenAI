import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import { MotiView } from "moti";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import YoutubePlayer from "react-native-youtube-iframe";

interface DiagnosisData {
  disease: string;
  chemical_solution: string;
  organic_solution: string;
}

interface ComplianceData {
  eu_export_status: string;
  recommendation: string;
  safety_gear: string[];
  tank_dose: string;
}

interface EconomicsData {
  crop?: string;
  mandi_price: string;
  decisions?: {
    loss_percentage: string;
    decision: string;
    savings: string;
    treatment_cost: string;
  }[];
  decision: string;
}

interface TutorialData {
  video_title: string | null;
  video_url: string | null;
  application_tip:
    | {
        neem_oil_tip?: string;
        general_advice?: string;
      }
    | string;
}

interface WeatherData {
  spray_window?: string;
  temperature_range?: string;
  precipitation?: string;
  humidity?: string;
  optimal_timing?: string;
  summary?: string;
}

interface Solution {
  diagnosis: DiagnosisData;
  compliance: ComplianceData;
  economics: EconomicsData;
  tutorial: TutorialData;
  weather: WeatherData;
}

interface ChatMessage {
  id: string;
  text: string;
  sender: "user" | "bot";
  timestamp: Date;
}

export default function ResultScreen() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const disease = params.disease as string;

  const [loading, setLoading] = useState(true);
  const [solution, setSolution] = useState<Solution | null>(null);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);

  // Chatbot states
  const [chatVisible, setChatVisible] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isBotTyping, setIsBotTyping] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;

  // Lightweight Moti-based skeleton block (simple pulse)
  const SkeletonBlock = ({
    width = "100%",
    height = 16,
    borderRadius = 8,
    style,
  }: any) => (
    <MotiView
      from={{ opacity: 0.6 }}
      animate={{ opacity: 1 }}
      transition={{ loop: true, type: "timing", duration: 800 }}
      style={[
        { backgroundColor: "#f0fdf4", width, height, borderRadius },
        style,
      ]}
    />
  );

  // Extract YouTube video ID from URL
  const extractVideoId = (url: string): string | null => {
    const regex =
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/;
    const match = url.match(regex);
    return match ? match[1] : null;
  };

  const onVideoStateChange = useCallback((state: string) => {
    if (state === "ended") {
      setIsVideoPlaying(false);
    }
  }, []);

  // Format disease name for display
  const formatDiseaseName = (name: string): string => {
    return name?.replace(/___/g, " - ").replace(/_/g, " ") || "Unknown Disease";
  };

  // Helper function to render values that might be objects or arrays
  const renderValue = (value: any): string => {
    if (value === null || value === undefined) return "";
    if (typeof value === "string") return value;
    if (typeof value === "number") return value.toString();
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (Array.isArray(value)) {
      return value
        .map((item) => {
          if (typeof item === "string" || typeof item === "number") {
            return item.toString();
          }
          return "[Object]";
        })
        .join(", ");
    }
    if (typeof value === "object") {
      try {
        // For simple objects, show key-value pairs
        const entries = Object.entries(value);
        if (entries.length <= 3) {
          return entries
            .map(([key, val]) => {
              const cleanKey = key.replace(/_/g, " ");
              if (typeof val === "string" || typeof val === "number") {
                return `${cleanKey}: ${val}`;
              }
              return `${cleanKey}: [Complex]`;
            })
            .join("\n");
        }
        return "[Complex Object]";
      } catch {
        return "[Object]";
      }
    }
    return String(value);
  };

  // Fetch detailed analysis from backend
  const fetchBackendAnalysis = async () => {
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem("token");
      if (!token) {
        Alert.alert(
          "Error",
          "No authentication token found. Please login again."
        );
        setLoading(false);
        return;
      }

      const detectedDisease = formatDiseaseName(disease);
      const response = await fetch(
        "https://710lwzq8-8000.inc1.devtunnels.ms/consult/diagnose",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            detected_disease: detectedDisease,
          }),
        }
      );

      const data = await response.json();
      console.log("Full API Response:", JSON.stringify(data, null, 2));
      if (response.ok) {
        // Handle nested report_data structure
        const reportData = data.report_data?.report_data || data.report_data;
        console.log("Parsed report_data:", JSON.stringify(reportData, null, 2));
        setSolution(reportData);
        // Start entrance animations
        Animated.parallel([
          Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(slideAnim, {
            toValue: 0,
            duration: 600,
            useNativeDriver: true,
          }),
        ]).start();
      } else {
        Alert.alert("Error", data.message || "Failed to get detailed analysis");
      }
    } catch (error) {
      console.error("API Error:", error);
      Alert.alert("Error", "Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Trigger API call on mount
  useEffect(() => {
    fetchBackendAnalysis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pulse animation for chat button
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Voice recognition events
  useSpeechRecognitionEvent("start", () => {
    setIsListening(true);
  });

  useSpeechRecognitionEvent("end", () => {
    setIsListening(false);
  });

  useSpeechRecognitionEvent("result", (event) => {
    if (event.results && event.results.length > 0) {
      const transcript = event.results[0]?.transcript;
      if (transcript) {
        setInputText(transcript);
      }
    }
  });

  useSpeechRecognitionEvent("error", (event) => {
    console.error("Speech error:", event.error);
    setIsListening(false);
    if (event.error !== "no-speech") {
      Alert.alert(
        t("form.voiceError") || "Voice Error",
        t("form.voiceErrorMessage") || "Could not recognize speech"
      );
    }
  });

  const startListening = async () => {
    try {
      if (Platform.OS === "android") {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
        );

        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert("Permission required", "Microphone permission denied");
          return;
        }
      }

      const languageCode =
        i18n.language === "mr"
          ? "mr-IN"
          : i18n.language === "hi"
          ? "hi-IN"
          : "en-US";

      ExpoSpeechRecognitionModule.start({
        lang: languageCode,
        interimResults: true,
        maxAlternatives: 1,
        continuous: false,
      });
    } catch (error) {
      console.error("Failed to start voice recognition:", error);
      Alert.alert(
        t("form.voiceError") || "Voice Error",
        t("form.voiceNotSupported") || "Voice recognition not supported"
      );
    }
  };

  const stopListening = () => {
    try {
      ExpoSpeechRecognitionModule.stop();
      setIsListening(false);
    } catch (error) {
      console.error("Failed to stop voice recognition:", error);
    }
  };

  const generateBotResponse = (userMessage: string): string => {
    const lowerMessage = userMessage.toLowerCase();

    // Context-aware responses based on the solution data
    if (
      lowerMessage.includes("medicine") ||
      lowerMessage.includes("spray") ||
      lowerMessage.includes("chemical") ||
      lowerMessage.includes("औषध") ||
      lowerMessage.includes("दवा")
    ) {
      return `Chemical Solution: ${solution?.diagnosis.chemical_solution}\n\nOrganic Solution: ${solution?.diagnosis.organic_solution}\n\nTank Dose: ${solution?.compliance.tank_dose}`;
    }

    if (
      lowerMessage.includes("dosage") ||
      lowerMessage.includes("how much") ||
      lowerMessage.includes("quantity") ||
      lowerMessage.includes("डोस") ||
      lowerMessage.includes("मात्रा")
    ) {
      return `Tank Dose: ${solution?.compliance.tank_dose}\n\n💡 Tip: ${solution?.tutorial.application_tip}`;
    }

    if (
      lowerMessage.includes("safe") ||
      lowerMessage.includes("danger") ||
      lowerMessage.includes("protect") ||
      lowerMessage.includes("सुरक्षा")
    ) {
      return `⚠️ SAFETY GEAR REQUIRED:\n${solution?.compliance.safety_gear
        .map((gear) => `• ${gear}`)
        .join("\n")}\n\n${solution?.compliance.recommendation}`;
    }

    if (
      lowerMessage.includes("export") ||
      lowerMessage.includes("eu") ||
      lowerMessage.includes("europe") ||
      lowerMessage.includes("निर्यात")
    ) {
      return `🌍 EU Export Status: ${solution?.compliance.eu_export_status}\n\n📋 Recommendation: ${solution?.compliance.recommendation}`;
    }

    if (
      lowerMessage.includes("price") ||
      lowerMessage.includes("cost") ||
      lowerMessage.includes("mandi") ||
      lowerMessage.includes("भाव") ||
      lowerMessage.includes("किंमत")
    ) {
      const savingsText =
        solution?.economics.decisions &&
        Array.isArray(solution?.economics.decisions)
          ? solution.economics.decisions
              .map(
                (item) =>
                  `• ${item.loss_percentage}% loss (${item.decision}): ${item.savings}`
              )
              .join("\n")
          : "No savings data available";
      return `📊 Market Information:\n\n🏪 Mandi Price: ${solution?.economics.mandi_price}\n\n💰 Potential Savings:\n${savingsText}\n\n✅ Decision: ${solution?.economics.decision}`;
    }

    if (
      lowerMessage.includes("saving") ||
      lowerMessage.includes("profit") ||
      lowerMessage.includes("worth") ||
      lowerMessage.includes("बचत") ||
      lowerMessage.includes("फायदा")
    ) {
      const savingsText =
        solution?.economics.decisions &&
        Array.isArray(solution?.economics.decisions)
          ? solution.economics.decisions
              .map(
                (item) =>
                  `• ${item.loss_percentage}% loss (${item.decision}): ${item.savings} (Treatment: ${item.treatment_cost})`
              )
              .join("\n")
          : "No savings data available";
      return `💰 Economic Analysis:\n\nMandi Price: ${
        solution?.economics.mandi_price
      }\n\nPotential Savings:\n${savingsText}\n\n${
        solution?.economics.decision === "PROCEED"
          ? "✅ Recommended to proceed with treatment!"
          : "⚠️ Consider alternatives."
      }`;
    }

    if (
      lowerMessage.includes("disease") ||
      lowerMessage.includes("problem") ||
      lowerMessage.includes("रोग") ||
      lowerMessage.includes("समस्या")
    ) {
      return `🔍 Detected Disease:\n${solution?.diagnosis.disease}\n\n💊 Chemical: ${solution?.diagnosis.chemical_solution}\n🌿 Organic: ${solution?.diagnosis.organic_solution}`;
    }

    if (
      lowerMessage.includes("organic") ||
      lowerMessage.includes("natural") ||
      lowerMessage.includes("सेंद्रिय") ||
      lowerMessage.includes("नैसर्गिक")
    ) {
      return `🌿 Organic Solution:\n${solution?.diagnosis.organic_solution}\n\n✅ Safe for EU export\n💡 ${solution?.tutorial.application_tip}`;
    }

    if (
      lowerMessage.includes("video") ||
      lowerMessage.includes("tutorial") ||
      lowerMessage.includes("learn") ||
      lowerMessage.includes("व्हिडिओ")
    ) {
      return `🎥 Watch Tutorial:\n"${solution?.tutorial.video_title}"\n\n💡 Application Tip: ${solution?.tutorial.application_tip}`;
    }

    if (
      lowerMessage.includes("weather") ||
      lowerMessage.includes("spray advice") ||
      lowerMessage.includes("when to spray") ||
      lowerMessage.includes("timing") ||
      lowerMessage.includes("हवामान") ||
      lowerMessage.includes("छिडकाव")
    ) {
      return `🌤️ Weather Spray Advice:\n\n📅 Spray Window: ${solution?.weather.spray_window}\n🌡️ Temperature: ${solution?.weather.temperature_range}\n🌧️ Precipitation: ${solution?.weather.precipitation}\n💧 Humidity: ${solution?.weather.humidity}\n⏰ Optimal Timing: ${solution?.weather.optimal_timing}\n\n📋 Summary: ${solution?.weather.summary}`;
    }

    // Default helpful response
    return `I can help you with:\n• 💊 Medicine & dosage info\n• 🌿 Organic alternatives\n• 🌍 EU export compliance\n• 💰 Economic analysis\n• 🛡️ Safety precautions\n• 🎥 Video tutorials\n• 🌤️ Weather spray advice\n\nWhat would you like to know about treating ${solution?.diagnosis.disease}?`;
  };

  const handleSendMessage = async () => {
    if (!inputText.trim()) return;

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      text: inputText.trim(),
      sender: "user",
      timestamp: new Date(),
    };

    setChatMessages((prev) => [...prev, userMessage]);
    setInputText("");
    Keyboard.dismiss();

    // Show typing indicator
    setIsBotTyping(true);

    // Simulate AI thinking time
    await new Promise((resolve) => setTimeout(resolve, 1000));

    const botResponse: ChatMessage = {
      id: (Date.now() + 1).toString(),
      text: generateBotResponse(userMessage.text),
      sender: "bot",
      timestamp: new Date(),
    };

    setChatMessages((prev) => [...prev, botResponse]);
    setIsBotTyping(false);

    // Scroll to bottom
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const openChatbot = () => {
    setChatVisible(true);
    if (chatMessages.length === 0) {
      // Welcome message
      const welcomeMessage: ChatMessage = {
        id: "welcome",
        text: `नमस्कार! 🌱 मी तुम्हाला "${solution?.diagnosis.disease}" च्या उपचारांबद्दल मदत करण्यासाठी येथे आहे.\n\nतुम्ही मला औषध, डोस, सुरक्षितता, खर्च किंवा उपचार कसे करावे याबद्दल काहीही विचारू शकता.`,
        sender: "bot",
        timestamp: new Date(),
      };
      setChatMessages([welcomeMessage]);
    }
  };

  const videoId = solution?.tutorial.video_url
    ? extractVideoId(solution.tutorial.video_url)
    : null;

  // Loading state with beautiful skeleton UI
  if (loading) {
    return (
      <View style={styles.container}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Loading Header with Animation */}
          <View style={styles.loadingHeaderCard}>
            <LinearGradient
              colors={["#10b981", "#059669"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.loadingHeaderGradient}
            >
              <View style={styles.loadingIconContainer}>
                <Ionicons name="leaf" size={32} color="#fff" />
              </View>
              <Text style={styles.loadingTitle}>🔬 Analyzing Disease...</Text>
              <Text style={styles.loadingSubtitle}>
                {formatDiseaseName(disease)}
              </Text>
            </LinearGradient>
          </View>

          {/* Skeleton Card 1: Disease Header (Moti) */}
          <View style={styles.skeletonCard}>
            <View style={{ padding: 20 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  marginBottom: 16,
                }}
              >
                <SkeletonBlock width={48} height={48} borderRadius={24} />
                <View style={{ marginLeft: 12 }}>
                  <SkeletonBlock width={150} height={20} borderRadius={4} />
                </View>
              </View>
              <SkeletonBlock
                width="100%"
                height={60}
                borderRadius={12}
                style={{ marginBottom: 12 }}
              />
              <SkeletonBlock
                width="100%"
                height={60}
                borderRadius={12}
                style={{ marginBottom: 12 }}
              />
              <SkeletonBlock width="100%" height={80} borderRadius={12} />
            </View>
          </View>

          {/* Skeleton Card 2: Safety & Compliance (Moti) */}
          <View style={styles.skeletonCard}>
            <View style={{ padding: 20 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  marginBottom: 16,
                }}
              >
                <SkeletonBlock width={48} height={48} borderRadius={24} />
                <View style={{ marginLeft: 12 }}>
                  <SkeletonBlock width={180} height={20} borderRadius={4} />
                </View>
              </View>
              <SkeletonBlock
                width="100%"
                height={50}
                borderRadius={12}
                style={{ marginBottom: 12 }}
              />
              <SkeletonBlock
                width="100%"
                height={70}
                borderRadius={12}
                style={{ marginBottom: 12 }}
              />
              <View style={{ flexDirection: "row", gap: 10 }}>
                <SkeletonBlock width={100} height={40} borderRadius={20} />
                <SkeletonBlock width={100} height={40} borderRadius={20} />
              </View>
            </View>
          </View>

          {/* Skeleton Card 3: Video Tutorial (Moti) */}
          <View style={styles.skeletonCard}>
            <View style={{ padding: 20 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  marginBottom: 16,
                }}
              >
                <SkeletonBlock width={48} height={48} borderRadius={24} />
                <View style={{ marginLeft: 12 }}>
                  <SkeletonBlock width={140} height={20} borderRadius={4} />
                </View>
              </View>
              <SkeletonBlock
                width="100%"
                height={180}
                borderRadius={12}
                style={{ marginBottom: 12 }}
              />
              <SkeletonBlock
                width="80%"
                height={16}
                borderRadius={4}
                style={{ marginBottom: 12 }}
              />
              <SkeletonBlock width="100%" height={60} borderRadius={12} />
            </View>
          </View>

          {/* Skeleton Card 4: Economics (Moti) */}
          <View style={styles.skeletonCard}>
            <View style={{ padding: 20 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  marginBottom: 16,
                }}
              >
                <SkeletonBlock width={48} height={48} borderRadius={24} />
                <View style={{ marginLeft: 12 }}>
                  <SkeletonBlock width={160} height={20} borderRadius={4} />
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 12, marginBottom: 16 }}>
                <SkeletonBlock width="48%" height={100} borderRadius={16} />
                <SkeletonBlock width="48%" height={100} borderRadius={16} />
              </View>
              <SkeletonBlock width="100%" height={56} borderRadius={16} />
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  if (!solution) {
    return (
      <View style={styles.errorContainer}>
        <Ionicons name="warning-outline" size={64} color="#f44336" />
        <Text style={styles.errorText}>Failed to fetch advice</Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={fetchBackendAnalysis}
        >
          <Text style={styles.retryButtonText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isProfit = solution.economics.decision === "PROCEED";

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Animated Header with Gradient */}
        <Animated.View
          style={[
            styles.header,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <LinearGradient
            colors={["#dc2626", "#991b1b"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.headerGradient}
          >
            <View style={styles.headerIconContainer}>
              <Ionicons name="bug" size={32} color="#fff" />
            </View>
            <Text style={styles.headerLabel}>🔬 DETECTED DISEASE</Text>
            <Text style={styles.diseaseName}>
              {solution?.diagnosis.disease || formatDiseaseName(disease)}
            </Text>
          </LinearGradient>
        </Animated.View>

        {/* Card 1: Diagnosis Agent */}
        <Animated.View
          style={[
            styles.card,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <LinearGradient
            colors={["#10b981", "#059669"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.cardHeaderGradient}
          >
            <Text style={styles.agentIcon}>🧪</Text>
            <Text style={styles.cardTitle}>Treatment Solutions</Text>
          </LinearGradient>

          <View style={styles.cardContent}>
            {/* Chemical Solution */}
            <View style={styles.solutionBox}>
              <View style={styles.solutionIconContainer}>
                <Ionicons name="flask" size={24} color="#3b82f6" />
              </View>
              <View style={styles.solutionTextContainer}>
                <Text style={styles.solutionLabel}>💊 Chemical Solution</Text>
                <Text style={styles.solutionValue}>
                  {renderValue(solution.diagnosis.chemical_solution)}
                </Text>
              </View>
            </View>

            {/* Organic Solution */}
            <View style={[styles.solutionBox, styles.organicBox]}>
              <View
                style={[
                  styles.solutionIconContainer,
                  styles.organicIconContainer,
                ]}
              >
                <Ionicons name="leaf" size={24} color="#22c55e" />
              </View>
              <View style={styles.solutionTextContainer}>
                <Text style={styles.solutionLabel}>🌿 Organic Solution</Text>
                <Text style={[styles.solutionValue, styles.organicValue]}>
                  {renderValue(solution.diagnosis.organic_solution)}
                </Text>
              </View>
            </View>

            {/* Tank Dose */}
            <View style={styles.dosageCard}>
              <LinearGradient
                colors={["#3b82f6", "#1d4ed8"]}
                style={styles.dosageGradient}
              >
                <Ionicons name="water" size={28} color="#fff" />
                <Text style={styles.dosageLabel}>Tank Dose (20L)</Text>
                <Text style={styles.dosageValue}>
                  {renderValue(solution.compliance.tank_dose)}
                </Text>
              </LinearGradient>
            </View>
          </View>
        </Animated.View>

        {/* Card 2: Compliance & Safety */}
        <Animated.View
          style={[
            styles.card,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <LinearGradient
            colors={["#f59e0b", "#d97706"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.cardHeaderGradient}
          >
            <Text style={styles.agentIcon}>🛡️</Text>
            <Text style={styles.cardTitle}>Safety & Compliance</Text>
          </LinearGradient>

          <View style={styles.cardContent}>
            {/* EU Export Status */}
            <View
              style={[
                styles.exportBadge,
                solution.compliance.eu_export_status.includes("BANNED")
                  ? styles.bannedBadge
                  : styles.allowedBadge,
              ]}
            >
              <Ionicons
                name={
                  solution.compliance.eu_export_status.includes("BANNED")
                    ? "close-circle"
                    : "checkmark-circle"
                }
                size={24}
                color="#fff"
              />
              <Text style={styles.exportBadgeText}>
                🌍 EU Export:{" "}
                {renderValue(solution.compliance.eu_export_status)}
              </Text>
            </View>

            {/* Recommendation */}
            <View style={styles.recommendationBox}>
              <Ionicons name="information-circle" size={20} color="#0369a1" />
              <Text style={styles.recommendationText}>
                {renderValue(solution.compliance.recommendation)}
              </Text>
            </View>

            {/* Safety Gear */}
            <View style={styles.safetySection}>
              <Text style={styles.safetyTitle}>⚠️ Required Safety Gear</Text>
              <View style={styles.safetyGearContainer}>
                {Array.isArray(solution.compliance.safety_gear) &&
                solution.compliance.safety_gear.length > 0 ? (
                  solution.compliance.safety_gear.map((gear, index) => (
                    <View key={index} style={styles.safetyGearItem}>
                      <Ionicons
                        name="shield-checkmark"
                        size={18}
                        color="#f59e0b"
                      />
                      <Text style={styles.safetyGearText}>{gear}</Text>
                    </View>
                  ))
                ) : (
                  <Text style={[styles.safetyGearText, { color: "#666" }]}>
                    No safety gear information available
                  </Text>
                )}
              </View>
            </View>
          </View>
        </Animated.View>

        {/* Card 3: Video Tutorial */}
        <Animated.View
          style={[
            styles.card,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <LinearGradient
            colors={["#ef4444", "#dc2626"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.cardHeaderGradient}
          >
            <Text style={styles.agentIcon}>🎬</Text>
            <Text style={styles.cardTitle}>Video Tutorial</Text>
          </LinearGradient>

          <View style={styles.cardContent}>
            {/* YouTube Player */}
            {videoId ? (
              <View style={styles.videoContainer}>
                <YoutubePlayer
                  height={200}
                  videoId={videoId}
                  play={isVideoPlaying}
                  onChangeState={onVideoStateChange}
                />
              </View>
            ) : (
              <View style={styles.videoPlaceholder}>
                <Ionicons name="videocam-off" size={48} color="#999" />
                <Text style={styles.noVideoText}>Video not available</Text>
              </View>
            )}

            <Text style={styles.videoTitle}>
              {renderValue(solution.tutorial.video_title)}
            </Text>

            {/* Application Tip */}
            <View style={styles.tipBox}>
              <View style={styles.tipHeader}>
                <Ionicons name="bulb" size={20} color="#f59e0b" />
                <Text style={styles.tipTitle}>Pro Tip</Text>
              </View>
              <Text style={styles.tipText}>
                {renderValue(solution.tutorial.application_tip) ||
                  "No application tips available"}
              </Text>
            </View>
          </View>
        </Animated.View>

        {/* Card 3: Weather Spray Advice */}
        <Animated.View
          style={[
            styles.card,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <LinearGradient
            colors={["#06b6d4", "#0891b2"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.cardHeaderGradient}
          >
            <Text style={styles.agentIcon}>🌤️</Text>
            <Text style={styles.cardTitle}>Weather Spray Advice</Text>
          </LinearGradient>

          <View style={styles.cardContent}>
            {/* Spray Window */}
            {solution.weather.spray_window && (
              <View style={styles.solutionBox}>
                <View style={styles.solutionIconContainer}>
                  <Ionicons name="calendar" size={24} color="#06b6d4" />
                </View>
                <View style={styles.solutionTextContainer}>
                  <Text style={styles.solutionLabel}>📅 Spray Window</Text>
                  <Text style={styles.solutionValue}>
                    {renderValue(solution.weather.spray_window)}
                  </Text>
                </View>
              </View>
            )}

            {/* Temperature Range */}
            {solution.weather.temperature_range && (
              <View style={styles.solutionBox}>
                <View style={styles.solutionIconContainer}>
                  <Ionicons name="thermometer" size={24} color="#06b6d4" />
                </View>
                <View style={styles.solutionTextContainer}>
                  <Text style={styles.solutionLabel}>🌡️ Temperature</Text>
                  <Text style={styles.solutionValue}>
                    {renderValue(solution.weather.temperature_range)}
                  </Text>
                </View>
              </View>
            )}

            {/* Precipitation */}
            {solution.weather.precipitation && (
              <View style={styles.solutionBox}>
                <View style={styles.solutionIconContainer}>
                  <Ionicons name="rainy" size={24} color="#06b6d4" />
                </View>
                <View style={styles.solutionTextContainer}>
                  <Text style={styles.solutionLabel}>🌧️ Precipitation</Text>
                  <Text style={styles.solutionValue}>
                    {renderValue(solution.weather.precipitation)}
                  </Text>
                </View>
              </View>
            )}

            {/* Humidity */}
            {solution.weather.humidity && (
              <View style={styles.solutionBox}>
                <View style={styles.solutionIconContainer}>
                  <Ionicons name="water" size={24} color="#06b6d4" />
                </View>
                <View style={styles.solutionTextContainer}>
                  <Text style={styles.solutionLabel}>💧 Humidity</Text>
                  <Text style={styles.solutionValue}>
                    {renderValue(solution.weather.humidity)}
                  </Text>
                </View>
              </View>
            )}

            {/* Optimal Timing */}
            {solution.weather.optimal_timing && (
              <View style={styles.recommendationBox}>
                <Ionicons name="time" size={20} color="#06b6d4" />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.recommendationText}>
                    ⏰ {renderValue(solution.weather.optimal_timing)}
                  </Text>
                </View>
              </View>
            )}

            {/* Summary */}
            {solution.weather.summary && (
              <View style={styles.recommendationBox}>
                <Ionicons name="information-circle" size={20} color="#06b6d4" />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.recommendationText}>
                    📋 {renderValue(solution.weather.summary)}
                  </Text>
                </View>
              </View>
            )}
          </View>
        </Animated.View>

        {/* Card 4: Economics */}
        <Animated.View
          style={[
            styles.card,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <LinearGradient
            colors={["#8b5cf6", "#7c3aed"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.cardHeaderGradient}
          >
            <Text style={styles.agentIcon}>💰</Text>
            <Text style={styles.cardTitle}>Economic Analysis</Text>
          </LinearGradient>

          <View style={styles.cardContent}>
            {/* Mandi Price */}
            <View style={styles.mandiPriceCard}>
              <LinearGradient
                colors={["#fef3c7", "#fde68a"]}
                style={styles.mandiPriceGradient}
              >
                <Ionicons name="storefront" size={32} color="#d97706" />
                <Text style={styles.mandiPriceLabel}>Current Mandi Price</Text>
                <Text style={styles.mandiPriceValue}>
                  {renderValue(solution.economics.mandi_price)}
                </Text>
              </LinearGradient>
            </View>

            {/* Potential Savings by Loss Percentage */}
            <Text style={styles.savingsHeader}>
              💡 Potential Savings by Loss Percentage
            </Text>
            <View style={styles.savingsContainer}>
              {solution.economics.decisions &&
              Array.isArray(solution.economics.decisions) ? (
                solution.economics.decisions.map((item, index) => {
                  let colors: readonly [string, string];
                  let iconColor: string;
                  let textColor: string;
                  let iconName:
                    | "checkmark-circle-outline"
                    | "alert-circle-outline"
                    | "information-circle-outline";

                  if (item.decision === "PROCEED") {
                    colors = ["#d1fae5", "#a7f3d0"]; // Green for PROCEED
                    iconColor = "#059669";
                    textColor = "#065f46";
                    iconName = "checkmark-circle-outline";
                  } else if (item.decision === "SALVAGE") {
                    colors = ["#fee2e2", "#fecaca"]; // Red for SALVAGE
                    iconColor = "#dc2626";
                    textColor = "#991b1b";
                    iconName = "alert-circle-outline";
                  } else {
                    colors = ["#fef3c7", "#fde68a"]; // Yellow for other cases
                    iconColor = "#d97706";
                    textColor = "#92400e";
                    iconName = "information-circle-outline";
                  }

                  return (
                    <View key={index} style={styles.savingsItem}>
                      <LinearGradient
                        colors={colors}
                        style={styles.savingsItemGradient}
                      >
                        <View style={styles.savingsItemHeader}>
                          <View style={styles.damageBadge}>
                            <Ionicons
                              name={iconName}
                              size={16}
                              color={iconColor}
                            />
                            <Text
                              style={[
                                styles.damageLevelText,
                                { color: textColor },
                              ]}
                            >
                              {item.loss_percentage}% Loss - {item.decision}
                            </Text>
                          </View>
                          <Ionicons
                            name="trending-up"
                            size={20}
                            color={iconColor}
                          />
                        </View>

                        <View style={styles.savingsDetails}>
                          <View style={styles.savingsRow}>
                            <Text
                              style={[
                                styles.savingsRowLabel,
                                { color: textColor },
                              ]}
                            >
                              Savings:
                            </Text>
                            <Text
                              style={[
                                styles.savingsRowValue,
                                styles.savingsAmount,
                                { color: iconColor },
                              ]}
                            >
                              {item.savings}
                            </Text>
                          </View>
                          <View style={styles.savingsRow}>
                            <Text
                              style={[
                                styles.savingsRowLabel,
                                { color: textColor },
                              ]}
                            >
                              Treatment Cost:
                            </Text>
                            <Text
                              style={[
                                styles.savingsRowValue,
                                { color: iconColor },
                              ]}
                            >
                              {item.treatment_cost}
                            </Text>
                          </View>
                        </View>
                      </LinearGradient>
                    </View>
                  );
                })
              ) : (
                <View style={styles.savingsItem}>
                  <Text
                    style={[
                      styles.savingsRowLabel,
                      { color: "#666", textAlign: "center" },
                    ]}
                  >
                    No savings data available
                  </Text>
                </View>
              )}
            </View>

            {/* Decision Badge */}
            <View
              style={[
                styles.decisionBadge,
                isProfit ? styles.proceedBadge : styles.cautionBadge,
              ]}
            >
              <LinearGradient
                colors={
                  isProfit ? ["#22c55e", "#16a34a"] : ["#f59e0b", "#d97706"]
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.decisionGradient}
              >
                <Ionicons
                  name={isProfit ? "checkmark-circle" : "alert-circle"}
                  size={28}
                  color="#fff"
                />
                <Text style={styles.decisionText}>
                  {isProfit
                    ? "✅ PROCEED WITH TREATMENT"
                    : "⚠️ REVIEW ALTERNATIVES"}
                </Text>
              </LinearGradient>
            </View>
          </View>
        </Animated.View>

        {/* Bottom spacing */}
        <View style={styles.bottomSpace} />
      </ScrollView>

      {/* Scan Again Button - Fixed at bottom */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.scanAgainButton}
          onPress={() => router.back()}
        >
          <LinearGradient
            colors={["#10b981", "#059669"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.scanAgainGradient}
          >
            <Ionicons name="scan" size={24} color="#fff" />
            <Text style={styles.scanAgainText}>Scan Again</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>

      {/* Floating Chatbot Button */}
      {!loading && (
        <Animated.View
          style={[
            styles.chatFloatingButton,
            { transform: [{ scale: pulseAnim }] },
          ]}
        >
          <TouchableOpacity
            style={styles.chatButton}
            onPress={openChatbot}
            activeOpacity={0.8}
          >
            <Ionicons name="chatbubbles" size={28} color="#fff" />
            <View style={styles.chatBadge}>
              <Ionicons name="help-circle" size={16} color="#fff" />
            </View>
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* Chatbot Modal */}
      <Modal
        visible={chatVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setChatVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.chatContainer}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
        >
          {/* Chat Header */}
          <View style={styles.chatHeader}>
            <View style={styles.chatHeaderLeft}>
              <View style={styles.botAvatar}>
                <Ionicons name="leaf" size={24} color="#fff" />
              </View>
              <View>
                <Text style={styles.chatHeaderTitle}>AgriBrain Assistant</Text>
                <Text style={styles.chatHeaderSubtitle}>
                  Ask me about treatment
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => setChatVisible(false)}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={28} color="#666" />
            </TouchableOpacity>
          </View>

          {/* Chat Messages */}
          <ScrollView
            ref={scrollViewRef}
            style={styles.chatMessages}
            contentContainerStyle={styles.chatMessagesContent}
            onContentSizeChange={() =>
              scrollViewRef.current?.scrollToEnd({ animated: true })
            }
          >
            {chatMessages.map((message) => (
              <View
                key={message.id}
                style={[
                  styles.messageBubble,
                  message.sender === "user"
                    ? styles.userBubble
                    : styles.botBubble,
                ]}
              >
                {message.sender === "bot" && (
                  <View style={styles.botAvatarSmall}>
                    <Ionicons name="leaf" size={16} color="#fff" />
                  </View>
                )}
                <View
                  style={[
                    styles.messageContent,
                    message.sender === "user"
                      ? styles.userMessageContent
                      : styles.botMessageContent,
                  ]}
                >
                  <Text
                    style={[
                      styles.messageText,
                      message.sender === "user"
                        ? styles.userMessageText
                        : styles.botMessageText,
                    ]}
                  >
                    {message.text}
                  </Text>
                  <Text
                    style={[
                      styles.messageTime,
                      message.sender === "user"
                        ? styles.userMessageTime
                        : styles.botMessageTime,
                    ]}
                  >
                    {message.timestamp.toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Text>
                </View>
              </View>
            ))}

            {/* Typing Indicator */}
            {isBotTyping && (
              <View style={[styles.messageBubble, styles.botBubble]}>
                <View style={styles.botAvatarSmall}>
                  <Ionicons name="leaf" size={16} color="#fff" />
                </View>
                <View style={[styles.messageContent, styles.botMessageContent]}>
                  <View style={styles.typingIndicator}>
                    <View style={styles.typingDot} />
                    <View style={styles.typingDot} />
                    <View style={styles.typingDot} />
                  </View>
                </View>
              </View>
            )}
          </ScrollView>

          {/* Chat Input */}
          <View style={styles.chatInputContainer}>
            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.chatInput}
                value={inputText}
                onChangeText={setInputText}
                placeholder={t("form.askQuestion") || "Ask about treatment..."}
                placeholderTextColor="#999"
                multiline
                maxLength={500}
              />
              <TouchableOpacity
                style={[
                  styles.voiceInputButton,
                  isListening && styles.voiceInputButtonActive,
                ]}
                onPress={() => {
                  if (isListening) {
                    stopListening();
                  } else {
                    startListening();
                  }
                }}
              >
                <Ionicons
                  name={isListening ? "mic" : "mic-outline"}
                  size={24}
                  color={isListening ? "#fff" : "#10b981"}
                />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[
                styles.sendButton,
                !inputText.trim() && styles.sendButtonDisabled,
              ]}
              onPress={handleSendMessage}
              disabled={!inputText.trim()}
            >
              <Ionicons name="send" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f0fdf4",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingTop: Platform.OS === "ios" ? 60 : 16,
  },
  // New Skeleton Loading Styles
  loadingHeaderCard: {
    marginBottom: 16,
    borderRadius: 20,
    overflow: "hidden",
    shadowColor: "#10b981",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  loadingHeaderGradient: {
    padding: 24,
    alignItems: "center",
  },
  loadingIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  loadingTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#fff",
    marginBottom: 8,
  },
  loadingSubtitle: {
    fontSize: 14,
    color: "rgba(255, 255, 255, 0.9)",
    textAlign: "center",
  },
  skeletonCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e6e6e6",
    borderRadius: 20,
    marginBottom: 16,
    shadowColor: "#c1c1c1ff",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,

    overflow: "hidden",
  },
  // Legacy loading styles (kept for compatibility)
  loadingHeader: {
    backgroundColor: "#fff",
    padding: 24,
    borderRadius: 16,
    marginBottom: 20,
    alignItems: "center",
    shadowColor: "#706f6fff",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  loadingText: {
    fontSize: 20,
    fontWeight: "700",
    color: "#5a5a5aff",
    marginBottom: 6,
  },
  loadingSubText: {
    fontSize: 14,
    color: "#6b7280",
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f5f5f5",
    padding: 20,
  },
  errorText: {
    fontSize: 18,
    color: "#f44336",
    fontWeight: "600",
    marginTop: 16,
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: "#10b981",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  header: {
    marginBottom: 16,
    borderRadius: 20,
    overflow: "hidden",
    shadowColor: "#dc2626",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  headerGradient: {
    padding: 24,
    alignItems: "center",
  },
  headerIconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  headerLabel: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.9)",
    letterSpacing: 2,
    marginBottom: 8,
    fontWeight: "600",
  },
  diseaseName: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#fff",
    textAlign: "center",
    lineHeight: 28,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
    overflow: "hidden",
  },
  cardHeaderGradient: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  agentIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#fff",
  },
  cardContent: {
    padding: 20,
  },
  solutionBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#eff6ff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: "#3b82f6",
  },
  organicBox: {
    backgroundColor: "#f0fdf4",
    borderLeftColor: "#22c55e",
  },
  solutionIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#dbeafe",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  organicIconContainer: {
    backgroundColor: "#dcfce7",
  },
  solutionTextContainer: {
    flex: 1,
  },
  solutionLabel: {
    fontSize: 12,
    color: "#6b7280",
    fontWeight: "600",
    marginBottom: 4,
    textTransform: "uppercase",
  },
  solutionValue: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1e40af",
    lineHeight: 22,
  },
  organicValue: {
    color: "#166534",
  },
  dosageCard: {
    marginTop: 8,
    borderRadius: 16,
    overflow: "hidden",
  },
  dosageGradient: {
    padding: 20,
    alignItems: "center",
  },
  dosageLabel: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.9)",
    fontWeight: "600",
    marginTop: 8,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  dosageValue: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#fff",
    marginTop: 8,
    textAlign: "center",
    lineHeight: 24,
  },
  exportBadge: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    marginBottom: 16,
  },
  bannedBadge: {
    backgroundColor: "#dc2626",
  },
  allowedBadge: {
    backgroundColor: "#22c55e",
  },
  exportBadgeText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
    marginLeft: 10,
    flex: 1,
  },
  recommendationBox: {
    flexDirection: "row",
    backgroundColor: "#e0f2fe",
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    alignItems: "flex-start",
  },
  recommendationText: {
    flex: 1,
    marginLeft: 10,
    fontSize: 14,
    color: "#0369a1",
    lineHeight: 20,
  },
  safetySection: {
    backgroundColor: "#fef3c7",
    borderRadius: 12,
    padding: 16,
  },
  safetyTitle: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#92400e",
    marginBottom: 12,
  },
  safetyGearContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  safetyGearItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  safetyGearText: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: "600",
    color: "#92400e",
  },
  videoContainer: {
    borderRadius: 12,
    overflow: "hidden",
    marginBottom: 16,
  },
  videoPlaceholder: {
    height: 200,
    backgroundColor: "#1f2937",
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  noVideoText: {
    color: "#9ca3af",
    marginTop: 8,
    fontSize: 14,
  },
  videoTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1f2937",
    marginBottom: 16,
    lineHeight: 22,
  },
  tipBox: {
    backgroundColor: "#fffbeb",
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: "#f59e0b",
  },
  tipHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  tipTitle: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#b45309",
    marginLeft: 8,
  },
  tipText: {
    fontSize: 14,
    color: "#78350f",
    lineHeight: 20,
  },
  mandiPriceCard: {
    borderRadius: 16,
    overflow: "hidden",
    marginBottom: 20,
  },
  mandiPriceGradient: {
    padding: 20,
    alignItems: "center",
  },
  mandiPriceLabel: {
    fontSize: 12,
    color: "#92400e",
    fontWeight: "600",
    marginTop: 8,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  mandiPriceValue: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#d97706",
    marginTop: 4,
  },
  savingsHeader: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#1f2937",
    marginBottom: 12,
  },
  savingsContainer: {
    gap: 10,
    marginBottom: 16,
  },
  savingsItem: {
    borderRadius: 12,
    overflow: "hidden",
  },
  savingsItemGradient: {
    padding: 14,
  },
  savingsItemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  damageBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  damageLevelText: {
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  savingsDetails: {
    gap: 6,
  },
  savingsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  savingsRowLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  savingsRowValue: {
    fontSize: 14,
    fontWeight: "bold",
  },
  savingsAmount: {
    fontSize: 16,
  },
  economicsGrid: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 16,
  },
  economicsItem: {
    flex: 1,
    borderRadius: 16,
    overflow: "hidden",
  },
  economicsItemGradient: {
    padding: 16,
    alignItems: "center",
  },
  economicsLabel: {
    fontSize: 11,
    color: "#6b7280",
    fontWeight: "600",
    marginTop: 8,
    textTransform: "uppercase",
  },
  economicsValue: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#d97706",
    marginTop: 4,
  },
  savingsValue: {
    color: "#059669",
  },
  decisionBadge: {
    borderRadius: 16,
    overflow: "hidden",
  },
  proceedBadge: {},
  cautionBadge: {},
  decisionGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  decisionText: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#fff",
    marginLeft: 10,
  },
  bottomSpace: {
    height: 20,
  },
  footer: {
    padding: 16,
    paddingBottom: Platform.OS === "ios" ? 32 : 16,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
  },
  scanAgainButton: {
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#10b981",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  scanAgainGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
  },
  scanAgainText: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#fff",
    marginLeft: 10,
  },
  chatFloatingButton: {
    position: "absolute",
    right: 20,
    bottom: 100,
    zIndex: 999,
  },
  chatButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#10b981",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#10b981",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 10,
  },
  chatBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#f59e0b",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#fff",
  },
  chatContainer: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  chatHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#fff",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "ios" ? 50 : 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#e0e0e0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  chatHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  botAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#10b981",
    justifyContent: "center",
    alignItems: "center",
  },
  chatHeaderTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
  },
  chatHeaderSubtitle: {
    fontSize: 12,
    color: "#666",
  },
  closeButton: {
    padding: 8,
  },
  chatMessages: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  chatMessagesContent: {
    padding: 16,
    paddingBottom: 8,
  },
  messageBubble: {
    flexDirection: "row",
    marginBottom: 16,
    alignItems: "flex-end",
  },
  userBubble: {
    justifyContent: "flex-end",
  },
  botBubble: {
    justifyContent: "flex-start",
  },
  botAvatarSmall: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#10b981",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },
  messageContent: {
    maxWidth: "75%",
    borderRadius: 16,
    padding: 12,
  },
  userMessageContent: {
    backgroundColor: "#10b981",
    borderBottomRightRadius: 4,
  },
  botMessageContent: {
    backgroundColor: "#fff",
    borderBottomLeftRadius: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 4,
  },
  userMessageText: {
    color: "#fff",
  },
  botMessageText: {
    color: "#333",
  },
  messageTime: {
    fontSize: 10,
  },
  userMessageTime: {
    color: "rgba(255, 255, 255, 0.8)",
    textAlign: "right",
  },
  botMessageTime: {
    color: "#999",
  },
  typingIndicator: {
    flexDirection: "row",
    gap: 4,
    padding: 4,
  },
  typingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#10b981",
    opacity: 0.6,
  },
  chatInputContainer: {
    flexDirection: "row",
    padding: 12,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#e0e0e0",
    alignItems: "flex-end",
    gap: 8,
    paddingBottom: Platform.OS === "ios" ? 32 : 12,
  },
  inputWrapper: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: "#f5f5f5",
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: "center",
    gap: 8,
  },
  chatInput: {
    flex: 1,
    fontSize: 15,
    color: "#333",
    maxHeight: 100,
    paddingVertical: 4,
  },
  voiceInputButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#10b981",
  },
  voiceInputButtonActive: {
    backgroundColor: "#10b981",
    borderColor: "#10b981",
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#10b981",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  sendButtonDisabled: {
    backgroundColor: "#d1d5db",
    opacity: 0.5,
  },
});
