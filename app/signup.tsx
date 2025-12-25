import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  KeyboardAvoidingView,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useAuth } from "../context/AuthContext";

type VoiceField = "name" | "location" | "state";

export default function SignupScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { signup } = useAuth();

  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    location: "",
    // state: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Voice recognition states
  const [isListening, setIsListening] = useState(false);
  const [activeField, setActiveField] = useState<VoiceField | null>(null);

  useSpeechRecognitionEvent("start", () => {
    setIsListening(true);
  });

  useSpeechRecognitionEvent("end", () => {
    setIsListening(false);
  });

  useSpeechRecognitionEvent("result", (event) => {
    if (event.results && event.results.length > 0 && activeField) {
      const transcript = event.results[0]?.transcript;
      if (transcript) {
        setFormData((prev) => ({
          ...prev,
          [activeField]: transcript,
        }));
      }
    }
  });

  useSpeechRecognitionEvent("error", (event) => {
    console.error("Speech error:", event.error);
    setIsListening(false);
    setActiveField(null);
    if (event.error !== "no-speech") {
      Alert.alert(t("form.voiceError"), t("form.voiceErrorMessage"));
    }
  });

  const startListening = async (field: VoiceField) => {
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

      setActiveField(field);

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
      Alert.alert(t("form.voiceError"), t("form.voiceNotSupported"));
    }
  };

  const stopListening = () => {
    try {
      ExpoSpeechRecognitionModule.stop();
      setIsListening(false);
      setActiveField(null);
    } catch (error) {
      console.error("Failed to stop voice recognition:", error);
    }
  };

  const handleSignup = async () => {
    // Validation
    if (
      !formData.name ||
      !formData.phone ||
      !formData.location ||
      // !formData.state ||
      !formData.password
    ) {
      Alert.alert(t("auth.error"), t("auth.fillAllFields"));
      return;
    }

    // Phone validation (10 digits)
    const phoneRegex = /^\d{10}$/;
    if (!phoneRegex.test(formData.phone)) {
      Alert.alert(t("auth.error"), t("auth.invalidPhone"));
      return;
    }

    // Password validation (minimum 6 characters)
    if (formData.password.length < 6) {
      Alert.alert(t("auth.error"), t("auth.passwordTooShort"));
      return;
    }

    // Password match
    if (formData.password !== formData.confirmPassword) {
      Alert.alert(t("auth.error"), t("auth.passwordMismatch"));
      return;
    }

    setIsLoading(true);

    try {
      const payload = {
        full_name: formData.name,
        phone_no: formData.phone,
        village: formData.location, // using single location input as village
        city: formData.location, // using same value for city (adjust if you collect separately)
        // state: formData.state,
        password: formData.password,
        confirm_password: formData.confirmPassword,
      };
      const bodyString = JSON.stringify(payload);

      const response = await fetch(
        "https://710lwzq8-8000.inc1.devtunnels.ms/auth/signup",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: bodyString,
        }
      );

      const responseText = await response.text();
      let parsed = null;
      try {
        parsed = JSON.parse(responseText);
      } catch (e) {
        // not JSON
      }

      if (response.ok) {
        console.log("Signup successful");
        // Clear any existing token and mobile_number
        await AsyncStorage.removeItem("token");
        await AsyncStorage.removeItem("mobile_number");
        // Store the new JWT token
        if (parsed && parsed.token) {
          await AsyncStorage.setItem("token", parsed.token);
        }
        router.replace("/form");
      } else {
        console.log("Signup failed with parsed data:", parsed);
        // backend validation errors often appear in parsed.detail
        if (parsed && parsed.detail) {
          console.log("Backend validation detail:", parsed.detail);
        }
        const message =
          (parsed && (parsed.message || JSON.stringify(parsed))) ||
          responseText ||
          t("auth.signupFailed");
        Alert.alert(t("auth.error"), message);
      }
    } catch (error) {
      console.error("Signup error (fetch/network):", error);
      Alert.alert(t("auth.error"), t("auth.signupFailed"));
    } finally {
      setIsLoading(false);
    }
  };

  const goToLogin = () => {
    router.push("/login");
  };

  const renderVoiceButton = (field: VoiceField) => (
    <TouchableOpacity
      style={[
        styles.voiceButton,
        isListening && activeField === field && styles.voiceButtonActive,
      ]}
      onPress={() => {
        if (isListening && activeField === field) {
          stopListening();
        } else {
          startListening(field);
        }
      }}
    >
      <Ionicons
        name={isListening && activeField === field ? "mic" : "mic-outline"}
        size={20}
        color={isListening && activeField === field ? "#fff" : "#10b981"}
      />
    </TouchableOpacity>
  );

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>{t("auth.createAccount")}</Text>
          <Text style={styles.subtitle}>{t("auth.signupSubtitle")}</Text>
        </View>

        {/* Form */}
        <View style={styles.form}>
          {/* Name Field with Voice */}
          <View style={styles.fieldContainer}>
            <Text style={styles.label}>{t("auth.name")}</Text>
            <View style={styles.inputRow}>
              <View style={[styles.inputContainer, { flex: 1 }]}>
                <Ionicons
                  name="person-outline"
                  size={20}
                  color="#6b7280"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  value={formData.name}
                  onChangeText={(text) =>
                    setFormData({ ...formData, name: text })
                  }
                  placeholder={t("auth.namePlaceholder")}
                  placeholderTextColor="#9ca3af"
                />
              </View>
              {renderVoiceButton("name")}
            </View>
          </View>

          {/* Phone Field */}
          <View style={styles.fieldContainer}>
            <Text style={styles.label}>{t("auth.phone")}</Text>
            <View style={styles.inputContainer}>
              <Ionicons
                name="call-outline"
                size={20}
                color="#6b7280"
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                value={formData.phone}
                onChangeText={(text) =>
                  setFormData({ ...formData, phone: text })
                }
                placeholder={t("auth.phonePlaceholder")}
                placeholderTextColor="#9ca3af"
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                maxLength={10}
              />
            </View>
          </View>

          {/* Location Field with Voice */}
          <View style={styles.fieldContainer}>
            <Text style={styles.label}>{t("auth.location")}</Text>
            <View style={styles.inputRow}>
              <View style={[styles.inputContainer, { flex: 1 }]}>
                <Ionicons
                  name="location-outline"
                  size={20}
                  color="#6b7280"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  value={formData.location}
                  onChangeText={(text) =>
                    setFormData({ ...formData, location: text })
                  }
                  placeholder={t("auth.locationPlaceholder")}
                  placeholderTextColor="#9ca3af"
                />
              </View>
              {renderVoiceButton("location")}
            </View>
          </View>

          {/* State Field with Voice */}
          

          {/* Password Field */}
          <View style={styles.fieldContainer}>
            <Text style={styles.label}>{t("auth.password")}</Text>
            <View style={styles.inputContainer}>
              <Ionicons
                name="lock-closed-outline"
                size={20}
                color="#6b7280"
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                value={formData.password}
                onChangeText={(text) =>
                  setFormData({ ...formData, password: text })
                }
                placeholder={t("auth.passwordPlaceholder")}
                placeholderTextColor="#9ca3af"
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={styles.eyeIcon}
              >
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color="#6b7280"
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Confirm Password Field */}
          <View style={styles.fieldContainer}>
            <Text style={styles.label}>{t("auth.confirmPassword")}</Text>
            <View style={styles.inputContainer}>
              <Ionicons
                name="lock-closed-outline"
                size={20}
                color="#6b7280"
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                value={formData.confirmPassword}
                onChangeText={(text) =>
                  setFormData({ ...formData, confirmPassword: text })
                }
                placeholder={t("auth.confirmPasswordPlaceholder")}
                placeholderTextColor="#9ca3af"
                secureTextEntry={!showConfirmPassword}
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                style={styles.eyeIcon}
              >
                <Ionicons
                  name={showConfirmPassword ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color="#6b7280"
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Voice Instructions */}
          <View style={styles.voiceInstructions}>
            <Ionicons
              name="information-circle-outline"
              size={18}
              color="#6b7280"
            />
            <Text style={styles.voiceInstructionsText}>
              {t("form.voiceInstructions")}
            </Text>
          </View>

          {/* Signup Button */}
          <TouchableOpacity
            style={[
              styles.signupButton,
              isLoading && styles.signupButtonDisabled,
            ]}
            onPress={handleSignup}
            disabled={isLoading}
          >
            {isLoading ? (
              <Text style={styles.signupButtonText}>{t("common.loading")}</Text>
            ) : (
              <Text style={styles.signupButtonText}>{t("auth.signup")}</Text>
            )}
          </TouchableOpacity>

          {/* Login Link */}
          <View style={styles.loginContainer}>
            <Text style={styles.loginText}>{t("auth.hasAccount")}</Text>
            <TouchableOpacity onPress={goToLogin}>
              <Text style={styles.loginLink}>{t("auth.loginNow")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f0fdf4",
  },
  scrollContent: {
    flexGrow: 1,
    padding: 20,
    paddingTop: 40,
  },
  header: {
    alignItems: "center",
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#10b981",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: "#6b7280",
    textAlign: "center",
  },
  form: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  fieldContainer: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 8,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  inputIcon: {
    paddingLeft: 16,
  },
  input: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 14,
    fontSize: 16,
    color: "#1f2937",
  },
  eyeIcon: {
    paddingRight: 16,
  },
  voiceButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#10b981",
  },
  voiceButtonActive: {
    backgroundColor: "#10b981",
    borderColor: "#10b981",
  },
  voiceInstructions: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ecfdf5",
    padding: 10,
    borderRadius: 10,
    marginBottom: 16,
    gap: 8,
  },
  voiceInstructionsText: {
    flex: 1,
    fontSize: 12,
    color: "#6b7280",
  },
  signupButton: {
    backgroundColor: "#10b981",
    paddingVertical: 16,
    borderRadius: 30,
    alignItems: "center",
    marginTop: 8,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  signupButtonDisabled: {
    backgroundColor: "#6ee7b7",
  },
  signupButtonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
  loginContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 20,
  },
  loginText: {
    fontSize: 14,
    color: "#6b7280",
  },
  loginLink: {
    fontSize: 14,
    fontWeight: "600",
    color: "#10b981",
    marginLeft: 4,
  },
});
