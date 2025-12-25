import { Ionicons } from "@expo/vector-icons";
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import { MotiView } from "moti";
import React, { useEffect, useRef, useState } from "react";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Helper to safely render values that might be objects
const renderValue = (value: any): string => {
  if (value === null || value === undefined) return "N/A";
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (typeof value === "object") {
    if (Array.isArray(value)) {
      return value.map((item) => renderValue(item)).join(", ");
    }
    const keys = Object.keys(value);
    if (keys.length === 0) return "N/A";
    return keys.map((key) => `${key}: ${renderValue(value[key])}`).join("\n");
  }
  return String(value);
};

interface ChatMessage {
  id: string;
  text: string;
  sender: "user" | "bot";
  timestamp: Date;
}

interface Solution {
  diagnosis: {
    disease: string;
    chemical_solution: string;
    organic_solution: string;
  };
  compliance: {
    eu_export_status: string;
    recommendation: string;
    safety_gear: string[];
    tank_dose: string;
  };
  economics: {
    mandi_price: string;
    potential_savings: string;
    decision: string;
  };
  tutorial: { video_title: string; video_url: string; application_tip: string };
  weather: {
    spray_advice: {
      spray_time: string;
      conditions: {
        precipitation: string;
        daytime_temperature_range: string;
        humidity_range: string;
      };
      recommendations: Array<{
        best_time?: string;
        reason?: string;
        solution_choice?: string;
        note?: string;
        humidity_warning?: string;
      }>;
    };
  };
}

export default function ChatbotModal({
  visible,
  onClose,
  solution,
}: {
  visible: boolean;
  onClose: () => void;
  solution: Solution | null;
}) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isBotTyping, setIsBotTyping] = useState(false);
  const [language, setLanguage] = useState<"ENG" | "HIN" | "MAR">("ENG");
  const scrollViewRef = useRef<ScrollView>(null);
  const micPulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (visible && chatMessages.length === 0) {
      const welcomeMessage: ChatMessage = {
        id: "welcome",
        text: `नमस्कार! 🌱 मी तुम्हाला "${solution?.diagnosis.disease}" च्या उपचारांबद्दल मदत करण्यासाठी येथे आहे.\n\nतुम्ही मला औषध, डोस, सुरक्षितता, खर्च किंवा उपचार कसे करावे याबद्दल काहीही विचारू शकता.`,
        sender: "bot",
        timestamp: new Date(),
      };
      setChatMessages([welcomeMessage]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Mic pulse animation
  useEffect(() => {
    if (isListening) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(micPulseAnim, {
            toValue: 1.3,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(micPulseAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      micPulseAnim.setValue(1);
    }
  }, [isListening, micPulseAnim]);

  useSpeechRecognitionEvent("start", () => setIsListening(true));
  useSpeechRecognitionEvent("end", () => setIsListening(false));
  useSpeechRecognitionEvent("result", (event) => {
    if (event.results && event.results.length > 0) {
      const transcript = event.results[0]?.transcript;
      if (transcript) setInputText(transcript);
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
        .map((g) => `• ${g}`)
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
      return `📊 Market Information:\n\n🏪 Mandi Price: ${solution?.economics.mandi_price}\n💰 Potential Savings: ${solution?.economics.potential_savings}\n\n✅ Decision: ${solution?.economics.decision}`;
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
      lowerMessage.includes("spray") ||
      lowerMessage.includes("when") ||
      lowerMessage.includes("time") ||
      lowerMessage.includes("मौसम") ||
      lowerMessage.includes("स्प्रे")
    ) {
      const sprayAdvice = solution?.weather.spray_advice;
      return `🌤️ Weather & Spray Advice:\n\n⏰ Spray Time: ${
        sprayAdvice?.spray_time === "Yes"
          ? "✅ Good to Spray"
          : "❌ Not Recommended"
      }\n\n🌧️ Precipitation: ${
        sprayAdvice?.conditions.precipitation
      }\n🌡️ Temperature: ${
        sprayAdvice?.conditions.daytime_temperature_range
      }\n💧 Humidity: ${
        sprayAdvice?.conditions.humidity_range
      }\n\n💡 Recommendations:\n${sprayAdvice?.recommendations
        .map((rec) => {
          if (rec.best_time)
            return `• Best Time: ${rec.best_time} - ${rec.reason}`;
          if (rec.solution_choice)
            return `• Solution: ${rec.solution_choice} - ${rec.note}`;
          if (rec.humidity_warning) return `• Warning: ${rec.humidity_warning}`;
          return "";
        })
        .filter(Boolean)
        .join("\n")}`;
    }

    if (
      lowerMessage.includes("temperature") ||
      lowerMessage.includes("hot") ||
      lowerMessage.includes("cold") ||
      lowerMessage.includes("तापमान")
    ) {
      return `🌡️ Current Temperature: ${
        solution?.weather.spray_advice.conditions.daytime_temperature_range
      }\n\n💡 ${
        solution?.weather.spray_advice.recommendations.find((r) => r.best_time)
          ?.reason || "Monitor temperature for optimal spraying."
      }`;
    }

    if (
      lowerMessage.includes("humidity") ||
      lowerMessage.includes("rain") ||
      lowerMessage.includes("precipitation") ||
      lowerMessage.includes("नमी") ||
      lowerMessage.includes("पाऊस")
    ) {
      return `💧 Humidity: ${
        solution?.weather.spray_advice.conditions.humidity_range
      }\n🌧️ Precipitation: ${
        solution?.weather.spray_advice.conditions.precipitation
      }\n\n⚠️ ${
        solution?.weather.spray_advice.recommendations.find(
          (r) => r.humidity_warning
        )?.humidity_warning || "Check weather conditions before spraying."
      }`;
    }

    return `I can help you with:\n• 💊 Medicine & dosage info\n• 🌿 Organic alternatives\n• 🌍 EU export compliance\n• 💰 Economic analysis\n• 🛡️ Safety precautions\n• 🎥 Video tutorials\n• 🌤️ Weather & spray timing\n\nWhat would you like to know about treating ${solution?.diagnosis.disease}?`;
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

    setIsBotTyping(true);
    await new Promise((r) => setTimeout(r, 1000));

    const botResponse: ChatMessage = {
      id: (Date.now() + 1).toString(),
      text: generateBotResponse(userMessage.text),
      sender: "bot",
      timestamp: new Date(),
    };
    setChatMessages((prev) => [...prev, botResponse]);
    setIsBotTyping(false);

    setTimeout(
      () => scrollViewRef.current?.scrollToEnd({ animated: true }),
      100
    );
  };

  // Rich widget components
  const DiagnosisWidget = () => (
    <TouchableOpacity activeOpacity={0.9} style={styles.widgetCard}>
      <View style={styles.widgetHeader}>
        <Ionicons name="pulse" size={20} color="#10B981" />
        <Text style={styles.widgetTitle}>Diagnosis</Text>
      </View>
      <View style={styles.diagnosisContent}>
        <Text style={styles.diagnosisDisease}>
          {solution?.diagnosis.disease}
        </Text>
        <View style={styles.diagnosisRow}>
          <View style={styles.confidenceBadge}>
            <Text style={styles.confidenceText}>Confidence: 92%</Text>
          </View>
          <View style={styles.severityBadge}>
            <Ionicons name="warning" size={14} color="#fff" />
            <Text style={styles.severityText}>High Severity</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );

  const PrescriptionWidget = () => (
    <TouchableOpacity activeOpacity={0.9} style={styles.prescriptionCard}>
      <View style={styles.prescriptionHeader}>
        <Text style={styles.prescriptionIcon}>💊</Text>
        <View style={styles.prescriptionTitleContainer}>
          <Text style={styles.prescriptionLabel}>CHEMICAL SOLUTION</Text>
          <Text style={styles.prescriptionMedicine}>
            {renderValue(solution?.diagnosis.chemical_solution)}
          </Text>
        </View>
      </View>
      <View style={styles.divider} />
      <View style={styles.prescriptionHeader}>
        <Text style={styles.prescriptionIcon}>🌿</Text>
        <View style={styles.prescriptionTitleContainer}>
          <Text style={styles.prescriptionLabel}>ORGANIC SOLUTION</Text>
          <Text style={styles.prescriptionMedicine}>
            {renderValue(solution?.diagnosis.organic_solution)}
          </Text>
        </View>
      </View>
      <View style={styles.warningStrip}>
        <Ionicons name="shield-checkmark" size={14} color="#F59E0B" />
        <Text style={styles.warningText}>
          ⚠️{" "}
          {Array.isArray(solution?.compliance.safety_gear)
            ? solution?.compliance.safety_gear
                .map((g) => renderValue(g))
                .join(", ")
            : renderValue(solution?.compliance.safety_gear)}
        </Text>
      </View>
    </TouchableOpacity>
  );

  const VideoWidget = () => (
    <TouchableOpacity activeOpacity={0.9} style={styles.videoCard}>
      <View style={styles.videoThumbnail}>
        <View style={styles.playButton}>
          <Ionicons name="play" size={32} color="#fff" />
        </View>
      </View>
      <View style={styles.videoInfo}>
        <Ionicons name="videocam" size={16} color="#10B981" />
        <Text style={styles.videoTitle}>{solution?.tutorial.video_title}</Text>
      </View>
    </TouchableOpacity>
  );

  const FinanceWidget = () => {
    const savings = solution?.economics.potential_savings || "₹0";
    const price = solution?.economics.mandi_price || "₹0";
    const isProfitable = solution?.economics.decision === "PROCEED";

    return (
      <TouchableOpacity activeOpacity={0.9} style={styles.financeCard}>
        <View style={styles.financeHeader}>
          <Ionicons name="trending-up" size={20} color="#10B981" />
          <Text style={styles.financeTitle}>Munafa Calculator</Text>
          {isProfitable && (
            <View style={styles.profitableBadge}>
              <Ionicons name="checkmark-circle" size={16} color="#10B981" />
              <Text style={styles.profitableText}>Profitable</Text>
            </View>
          )}
        </View>
        <View style={styles.financeRow}>
          <View style={styles.financeItem}>
            <Text style={styles.financeLabel}>Market Price</Text>
            <Text style={styles.financeCost}>{price}</Text>
          </View>
          <View style={styles.financeDivider} />
          <View style={styles.financeItem}>
            <Text style={styles.financeLabel}>Potential Savings</Text>
            <Text style={styles.financeSavings}>{savings}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderBotMessage = (message: ChatMessage) => {
    // If it's the welcome message or a simple response, render widgets
    if (message.sender === "bot") {
      return (
        <View style={styles.botMessageContainer}>
          <View style={styles.botAvatarContainer}>
            <View style={styles.botAvatar}>
              <Ionicons name="leaf" size={20} color="#fff" />
            </View>
            <View style={styles.onlineDot} />
          </View>
          <View style={styles.botContentWrapper}>
            {message.text && (
              <View style={styles.botTextBubble}>
                <Text style={styles.botText}>{message.text}</Text>
                <Text style={styles.messageTimestamp}>
                  {message.timestamp.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </Text>
              </View>
            )}
            {message.id === "welcome" && (
              <View style={styles.widgetsContainer}>
                <DiagnosisWidget />
                <PrescriptionWidget />
                <VideoWidget />
                <FinanceWidget />
              </View>
            )}
          </View>
        </View>
      );
    }
    return null;
  };

  const renderUserMessage = (message: ChatMessage) => {
    if (message.sender === "user") {
      return (
        <View style={styles.userMessageContainer}>
          <View style={styles.userBubble}>
            <Text style={styles.userText}>{message.text}</Text>
            <Text style={styles.userTimestamp}>
              {message.timestamp.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </Text>
          </View>
        </View>
      );
    }
    return null;
  };

  const TypingIndicator = () => (
    <View style={styles.botMessageContainer}>
      <View style={styles.botAvatarContainer}>
        <View style={styles.botAvatar}>
          <Ionicons name="leaf" size={20} color="#fff" />
        </View>
        <View style={styles.onlineDot} />
      </View>
      <View style={styles.typingBubble}>
        <MotiView
          from={{ opacity: 0.3 }}
          animate={{ opacity: 1 }}
          transition={{ loop: true, type: "timing", duration: 600 }}
        >
          <View style={styles.typingDotsContainer}>
            <View style={styles.typingDot} />
            <View style={styles.typingDot} />
            <View style={styles.typingDot} />
          </View>
        </MotiView>
      </View>
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        {/* Modern Floating Header */}
        <View style={styles.floatingHeader}>
          <TouchableOpacity onPress={onClose} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#1F2937" />
          </TouchableOpacity>

          <View style={styles.headerCenter}>
            <View style={styles.agentAvatarContainer}>
              <View style={styles.agentAvatar}>
                <Ionicons name="leaf" size={24} color="#fff" />
              </View>
              <View style={styles.onlineDotLarge} />
            </View>
            <View>
              <Text style={styles.agentName}>Agri-Brain Assistant</Text>
              <Text style={styles.agentStatus}>Online • Ready to help</Text>
            </View>
          </View>

          {/* <TouchableOpacity
            style={styles.languageToggle}
            onPress={() => {
              setLanguage((prev) =>
                prev === "ENG" ? "HIN" : prev === "HIN" ? "MAR" : "ENG"
              );
            }}
          >
            <Text style={styles.languageText}>{language}</Text>
          </TouchableOpacity> */}
        </View>

        {/* Chat Stream */}
        <KeyboardAvoidingView
          style={styles.chatArea}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
        >
          <ScrollView
            ref={scrollViewRef}
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() =>
              scrollViewRef.current?.scrollToEnd({ animated: true })
            }
          >
            {chatMessages.map((message) => (
              <View key={message.id}>
                {renderUserMessage(message)}
                {renderBotMessage(message)}
              </View>
            ))}

            {isBotTyping && <TypingIndicator />}
          </ScrollView>

          {/* Modern Floating Input */}
          <View
            style={[
              styles.inputContainer,
              { paddingBottom: insets.bottom + 12 },
            ]}
          >
            <View style={styles.floatingInput}>
              <TouchableOpacity style={styles.attachButton}>
                <Ionicons name="add-circle" size={28} color="#10B981" />
              </TouchableOpacity>

              <TextInput
                style={styles.input}
                value={inputText}
                onChangeText={setInputText}
                placeholder="Ask a follow-up question..."
                placeholderTextColor="#9CA3AF"
                multiline
                maxLength={500}
              />

              <TouchableOpacity
                style={[
                  styles.micButton,
                  isListening && styles.micButtonActive,
                ]}
                onPress={() => {
                  if (isListening) stopListening();
                  else startListening();
                }}
              >
                <Animated.View style={{ transform: [{ scale: micPulseAnim }] }}>
                  <Ionicons
                    name={isListening ? "mic" : "mic-outline"}
                    size={24}
                    color="#fff"
                  />
                </Animated.View>
              </TouchableOpacity>
            </View>

            {inputText.trim().length > 0 && (
              <TouchableOpacity
                style={styles.sendButtonFloat}
                onPress={handleSendMessage}
                activeOpacity={0.8}
              >
                <Ionicons name="send" size={20} color="#fff" />
              </TouchableOpacity>
            )}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // Container
  container: {
    flex: 1,
    backgroundColor: "#F2F4F1", // Soft earthy cream
  },

  // Modern Floating Header
  floatingHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 6,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F9FAFB",
    justifyContent: "center",
    alignItems: "center",
  },
  headerCenter: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginLeft: 12,
  },
  agentAvatarContainer: {
    position: "relative",
    marginRight: 12,
  },
  agentAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#10B981",
    justifyContent: "center",
    alignItems: "center",
  },
  onlineDotLarge: {
    position: "absolute",
    bottom: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#10B981",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  agentName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1F2937",
    marginBottom: 2,
  },
  agentStatus: {
    fontSize: 12,
    color: "#6B7280",
  },
  languageToggle: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#10B981",
  },
  languageText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#10B981",
  },

  // Chat Area
  chatArea: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 8,
  },

  // Bot Message Container
  botMessageContainer: {
    flexDirection: "row",
    marginBottom: 20,
    alignItems: "flex-start",
  },
  botAvatarContainer: {
    position: "relative",
    marginRight: 12,
  },
  botAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#10B981",
    justifyContent: "center",
    alignItems: "center",
  },
  onlineDot: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#10B981",
    borderWidth: 2,
    borderColor: "#F2F4F1",
  },
  botContentWrapper: {
    flex: 1,
  },
  botTextBubble: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderTopLeftRadius: 4,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
    marginBottom: 12,
  },
  botText: {
    fontSize: 15,
    lineHeight: 22,
    color: "#1F2937",
    marginBottom: 6,
  },
  messageTimestamp: {
    fontSize: 11,
    color: "#9CA3AF",
  },

  // User Message
  userMessageContainer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: 20,
  },
  userBubble: {
    maxWidth: "75%",
    backgroundColor: "#10B981",
    borderRadius: 24,
    borderTopRightRadius: 4,
    padding: 16,
    shadowColor: "#10B981",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  userText: {
    fontSize: 15,
    lineHeight: 22,
    color: "#FFFFFF",
    marginBottom: 6,
  },
  userTimestamp: {
    fontSize: 11,
    color: "rgba(255, 255, 255, 0.8)",
    textAlign: "right",
  },

  // Typing Indicator
  typingBubble: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderTopLeftRadius: 4,
    paddingHorizontal: 20,
    paddingVertical: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  typingDotsContainer: {
    flexDirection: "row",
    gap: 6,
  },
  typingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#10B981",
  },

  // Widget Cards Container
  widgetsContainer: {
    gap: 12,
  },

  // Diagnosis Widget
  widgetCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  widgetHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  widgetTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1F2937",
    marginLeft: 8,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  diagnosisContent: {
    gap: 12,
  },
  diagnosisDisease: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1F2937",
  },
  diagnosisRow: {
    flexDirection: "row",
    gap: 10,
  },
  confidenceBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: "#DBEAFE",
  },
  confidenceText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1E40AF",
  },
  severityBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: "#DC2626",
    gap: 4,
  },
  severityText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#FFFFFF",
  },

  // Prescription Widget
  prescriptionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  prescriptionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
  },
  prescriptionIcon: {
    fontSize: 32,
  },
  prescriptionTitleContainer: {
    flex: 1,
  },
  prescriptionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#6B7280",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  prescriptionMedicine: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1F2937",
  },
  divider: {
    height: 1,
    backgroundColor: "#E5E7EB",
    marginVertical: 8,
  },
  warningStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 8,
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#92400E",
  },

  // Video Widget
  videoCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  videoThumbnail: {
    height: 160,
    backgroundColor: "#1F2937",
    justifyContent: "center",
    alignItems: "center",
  },
  playButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(16, 185, 129, 0.9)",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  videoInfo: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 8,
  },
  videoTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: "#1F2937",
  },

  // Finance Widget
  financeCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  financeHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    gap: 8,
  },
  financeTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1F2937",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    flex: 1,
  },
  profitableBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: "#D1FAE5",
    gap: 4,
  },
  profitableText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#10B981",
  },
  financeRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  financeItem: {
    flex: 1,
    alignItems: "center",
  },
  financeLabel: {
    fontSize: 12,
    color: "#6B7280",
    marginBottom: 6,
  },
  financeCost: {
    fontSize: 20,
    fontWeight: "700",
    color: "#DC2626",
  },
  financeSavings: {
    fontSize: 20,
    fontWeight: "700",
    color: "#10B981",
  },
  financeDivider: {
    width: 1,
    height: 40,
    backgroundColor: "#E5E7EB",
    marginHorizontal: 16,
  },

  // Modern Floating Input
  inputContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
  },
  floatingInput: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    paddingLeft: 8,
    paddingRight: 8,
    paddingVertical: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    gap: 10,
  },
  attachButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: "#1F2937",
    maxHeight: 100,
    paddingVertical: 8,
  },
  micButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#10B981",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#10B981",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  micButtonActive: {
    backgroundColor: "#059669",
  },
  sendButtonFloat: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#10B981",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#10B981",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
  },
});
