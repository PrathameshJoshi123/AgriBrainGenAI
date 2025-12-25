import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import React from "react";
import { Alert, TouchableOpacity } from "react-native";

interface LogoutButtonProps {
  style?: any;
}

export function LogoutButton({ style }: LogoutButtonProps) {
  const router = useRouter();

  const handleLogout = async () => {
    Alert.alert("Logout", "Are you sure you want to logout?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: async () => {
          await AsyncStorage.removeItem("token");
          await AsyncStorage.removeItem("mobile_number");
          router.replace("/login");
        },
      },
    ]);
  };

  return (
    <TouchableOpacity onPress={handleLogout} style={style}>
      <Ionicons name="log-out-outline" size={24} color="#fff" />
    </TouchableOpacity>
  );
}
