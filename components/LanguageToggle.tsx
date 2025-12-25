import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useLanguage } from "../context/LanguageContext";

interface LanguageToggleProps {
  style?: object;
}

export function LanguageToggle({ style }: LanguageToggleProps) {
  const { currentLabel, toggleLanguage } = useLanguage();

  return (
    <TouchableOpacity
      style={[styles.languageToggle, style]}
      onPress={toggleLanguage}
    >
      <View style={styles.languageButton}>
        <Text style={styles.languageText}>{currentLabel}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  languageToggle: {
    zIndex: 10,
  },
  languageButton: {
    backgroundColor: "#10b981",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  languageText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "bold",
  },
});
