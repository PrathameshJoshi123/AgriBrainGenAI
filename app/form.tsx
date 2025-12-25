import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";

type CropType =
  | "tomato"
  | "potato"
  | "onion"
  | "wheat"
  | "rice"
  | "cotton"
  | "sugarcane"
  | "soybean"
  | "other";
type GoalType = "export" | "local" | "both";
type PreferredLanguage = "en" | "hi" | "mr";

interface FormData {
  cropType: CropType | "";
  goal: GoalType | "";
  preferredLanguage: PreferredLanguage | "";
}

const cropOptions: CropType[] = [
  "tomato",
  "potato",
  "onion",
  "wheat",
  "rice",
  "cotton",
  "sugarcane",
  "soybean",
  "other",
];

const goalOptions: GoalType[] = ["export", "local", "both"];

const languageOptions: { code: PreferredLanguage; label: string }[] = [
  { code: "mr", label: "मराठी (Marathi)" },
  { code: "en", label: "English" },
  { code: "hi", label: "हिंदी (Hindi)" },
];

export default function FarmerForm() {
  const router = useRouter();
  const { t } = useTranslation();
  const { setLanguage } = useLanguage();
  const { user } = useAuth();

  const [formData, setFormData] = useState<FormData>({
    cropType: "",
    goal: "",
    preferredLanguage: "",
  });

  const [showCropDropdown, setShowCropDropdown] = useState(false);
  const [showGoalDropdown, setShowGoalDropdown] = useState(false);
  const [showLanguageDropdown, setShowLanguageDropdown] = useState(false);
  const [userName, setUserName] = useState("");
  const [userDetails, setUserDetails] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const token = await AsyncStorage.getItem("token");
        const mobileNumber = await AsyncStorage.getItem("mobile_number");
        console.log("Token:", token);
        console.log("Mobile Number:", mobileNumber);
        if (!token || !mobileNumber) {
          Alert.alert(
            "Error",
            "No token or mobile number found. Please log in."
          );
          router.replace("/login");
          return;
        }

        console.log("Fetching user data...");
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

        const response = await fetch(
          `https://710lwzq8-8000.inc1.devtunnels.ms/auth/user/${mobileNumber}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            signal: controller.signal,
          }
        );
        clearTimeout(timeoutId);
        console.log("Response status:", response.status);

        if (response.ok) {
          const data = await response.json();
          console.log("User data:", data);
          setUserName(data.name || "User");
          setUserDetails(data);
          // Pre-fill form if data exists
          if (data.crop_type) {
            setFormData((prev) => ({
              ...prev,
              cropType: data.crop_type.toLowerCase() as CropType,
            }));
          }
          if (data.goal) {
            setFormData((prev) => ({
              ...prev,
              goal: data.goal.toLowerCase() as GoalType,
            }));
          }
          if (data.language) {
            const langCode =
              data.language === "Marathi"
                ? "mr"
                : data.language === "Hindi"
                ? "hi"
                : "en";
            setFormData((prev) => ({
              ...prev,
              preferredLanguage: langCode as PreferredLanguage,
            }));
          }
        } else {
          console.log("Failed to fetch user data");
          Alert.alert("Error", "Failed to fetch user data");
        }
      } catch (error: any) {
        console.error("Fetch user data error:", error);
        if (error.name === "AbortError") {
          Alert.alert(
            "Error",
            "Request timed out. Please check your connection."
          );
        } else {
          Alert.alert("Error", "Network error");
        }
      } finally {
        console.log("Setting loading to false");
        setLoading(false);
      }
    };

    fetchUserData();
  }, []);

  const handleSubmit = async () => {
    if (!formData.cropType || !formData.goal) {
      Alert.alert(t("form.error"), t("form.fillAllFields"));
      return;
    }

    // If preferred language is selected, update the app language
    if (formData.preferredLanguage) {
      setLanguage(formData.preferredLanguage);
    }

    // Prepare data for backend
    const token = await AsyncStorage.getItem("token");
    const mobileNumber = await AsyncStorage.getItem("mobile_number");
    if (!token || !mobileNumber) {
      Alert.alert("Error", "Session expired. Please log in again.");
      router.replace("/login");
      return;
    }

    const cropType =
      formData.cropType.charAt(0).toUpperCase() + formData.cropType.slice(1); // Capitalize
    const goalMap = {
      export: "Export to EU",
      local: "Local Market",
      both: "Both",
    };
    const goal = goalMap[formData.goal] || formData.goal;
    const languageMap = {
      en: "English",
      hi: "Hindi",
      mr: "Marathi",
    };
    const preferredLanguage = formData.preferredLanguage
      ? languageMap[formData.preferredLanguage]
      : "Marathi";

    try {
      const response = await fetch(
        "https://710lwzq8-8000.inc1.devtunnels.ms/auth/crop-details",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            phone_no: mobileNumber,
            crop_type: cropType,
            goal: goal,
            preferred_language: preferredLanguage,
          }),
        }
      );

      if (response.ok) {
        const data = await response.json();
        console.log("Crop details updated:", data);
        // Navigate to scan screen
        router.push("/scan");
      } else {
        const errorData = await response.json();
        Alert.alert(
          "Error",
          errorData.message || "Failed to update crop details"
        );
      }
    } catch (error) {
      console.error("Submit error:", error);
      Alert.alert("Error", "Network error");
    }
  };

  const closeAllDropdowns = () => {
    setShowCropDropdown(false);
    setShowGoalDropdown(false);
    setShowLanguageDropdown(false);
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <Text>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Welcome message with user name */}
      {userName && (
        <View style={styles.welcomeContainer}>
          <Ionicons name="person-circle-outline" size={40} color="#10b981" />
          <Text style={styles.welcomeText}>
            {t("form.welcome")}, {userName}!
          </Text>
        </View>
      )}

      {/* User Details */}
      {userDetails && (
        <View style={styles.userDetailsContainer}>
          <Text style={styles.detailsTitle}>
            {/* {t("form.userDetails")} */}
            User Details
          </Text>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>
              {/* {t("form.mobile")}:  */}
              Mobile
            </Text>
            <Text style={styles.detailValue}>{userDetails.mobile_number}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>
              {/* {t("form.village")}:  */}
              Village
            </Text>
            <Text style={styles.detailValue}>{userDetails.village}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>
              {/* {t("form.city")}:  */}
              City
            </Text>
            <Text style={styles.detailValue}>{userDetails.city}</Text>
          </View>
          {userDetails.crop_type && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                {/* {t("form.cropType")}:  */}
                Crop Type
              </Text>
              <Text style={styles.detailValue}>{userDetails.crop_type}</Text>
            </View>
          )}
          {userDetails.goal && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                {/* {t("form.goal")}:  */}
                Goal
              </Text>
              <Text style={styles.detailValue}>{userDetails.goal}</Text>
            </View>
          )}
          {userDetails.language && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                {/* {t("form.language")}:  */}
                Language
              </Text>
              <Text style={styles.detailValue}>{userDetails.language}</Text>
            </View>
          )}
        </View>
      )}

      <Text style={styles.title}>{t("form.title")}</Text>
      <Text style={styles.subtitle}>{t("form.subtitle")}</Text>

      {/* Crop Type Dropdown */}
      <View style={styles.fieldContainer}>
        <Text style={styles.label}>{t("form.cropType")}</Text>
        <TouchableOpacity
          style={styles.dropdown}
          onPress={() => {
            closeAllDropdowns();
            setShowCropDropdown(!showCropDropdown);
          }}
        >
          <Text
            style={[
              styles.dropdownText,
              !formData.cropType && styles.placeholderText,
            ]}
          >
            {formData.cropType
              ? t(`form.crops.${formData.cropType}`)
              : t("form.selectCrop")}
          </Text>
          <Ionicons
            name={showCropDropdown ? "chevron-up" : "chevron-down"}
            size={20}
            color="#6b7280"
          />
        </TouchableOpacity>
        {showCropDropdown && (
          <View style={styles.dropdownList}>
            {cropOptions.map((crop) => (
              <TouchableOpacity
                key={crop}
                style={styles.dropdownItem}
                onPress={() => {
                  setFormData({ ...formData, cropType: crop });
                  setShowCropDropdown(false);
                }}
              >
                <Text style={styles.dropdownItemText}>
                  {t(`form.crops.${crop}`)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {/* Goal Dropdown */}
      <View style={styles.fieldContainer}>
        <Text style={styles.label}>{t("form.goal")}</Text>
        <TouchableOpacity
          style={styles.dropdown}
          onPress={() => {
            closeAllDropdowns();
            setShowGoalDropdown(!showGoalDropdown);
          }}
        >
          <Text
            style={[
              styles.dropdownText,
              !formData.goal && styles.placeholderText,
            ]}
          >
            {formData.goal
              ? t(`form.goals.${formData.goal}`)
              : t("form.selectGoal")}
          </Text>
          <Ionicons
            name={showGoalDropdown ? "chevron-up" : "chevron-down"}
            size={20}
            color="#6b7280"
          />
        </TouchableOpacity>
        {showGoalDropdown && (
          <View style={styles.dropdownList}>
            {goalOptions.map((goal) => (
              <TouchableOpacity
                key={goal}
                style={styles.dropdownItem}
                onPress={() => {
                  setFormData({ ...formData, goal: goal });
                  setShowGoalDropdown(false);
                }}
              >
                <Text style={styles.dropdownItemText}>
                  {t(`form.goals.${goal}`)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {/* Preferred Language Dropdown */}
      <View style={styles.fieldContainer}>
        <Text style={styles.label}>{t("form.preferredLanguage")}</Text>
        <TouchableOpacity
          style={styles.dropdown}
          onPress={() => {
            closeAllDropdowns();
            setShowLanguageDropdown(!showLanguageDropdown);
          }}
        >
          <Text
            style={[
              styles.dropdownText,
              !formData.preferredLanguage && styles.placeholderText,
            ]}
          >
            {formData.preferredLanguage
              ? languageOptions.find(
                  (l) => l.code === formData.preferredLanguage
                )?.label
              : t("form.selectLanguage")}
          </Text>
          <Ionicons
            name={showLanguageDropdown ? "chevron-up" : "chevron-down"}
            size={20}
            color="#6b7280"
          />
        </TouchableOpacity>
        {showLanguageDropdown && (
          <View style={styles.dropdownList}>
            {languageOptions.map((lang) => (
              <TouchableOpacity
                key={lang.code}
                style={styles.dropdownItem}
                onPress={() => {
                  setFormData({ ...formData, preferredLanguage: lang.code });
                  setShowLanguageDropdown(false);
                }}
              >
                <Text style={styles.dropdownItemText}>{lang.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {/* Submit Button */}
      <TouchableOpacity style={styles.submitButton} onPress={handleSubmit}>
        <Text style={styles.submitButtonText}>{t("form.submit")}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f0fdf4",
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  welcomeContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    gap: 10,
  },
  welcomeText: {
    fontSize: 18,
    fontWeight: "600",
    color: "#374151",
  },
  userDetailsContainer: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  detailsTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#10b981",
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: "row",
    marginBottom: 8,
  },
  detailLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
    width: 100,
  },
  detailValue: {
    fontSize: 14,
    color: "#6b7280",
    flex: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#10b981",
    marginBottom: 8,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 16,
    color: "#6b7280",
    marginBottom: 30,
    textAlign: "center",
  },
  fieldContainer: {
    marginBottom: 20,
    zIndex: 1,
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 8,
  },
  dropdown: {
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d1d5db",
  },
  dropdownText: {
    fontSize: 16,
    color: "#1f2937",
  },
  placeholderText: {
    color: "#9ca3af",
  },
  dropdownList: {
    backgroundColor: "#fff",
    borderRadius: 12,
    marginTop: 4,
    borderWidth: 1,
    borderColor: "#d1d5db",
    overflow: "hidden",
  },
  dropdownItem: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  dropdownItemText: {
    fontSize: 16,
    color: "#1f2937",
  },
  submitButton: {
    backgroundColor: "#10b981",
    paddingVertical: 16,
    borderRadius: 30,
    alignItems: "center",
    marginTop: 20,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  submitButtonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
});
