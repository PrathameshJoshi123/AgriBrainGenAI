import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, View } from "react-native";
import { LanguageToggle } from "../components/LanguageToggle";
import { LogoutButton } from "../components/LogoutButton";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { LanguageProvider } from "../context/LanguageContext";
import "../i18n";

function RootLayoutNav() {
  const { t } = useTranslation();
  const { isLoading, isAuthenticated } = useAuth();

  if (isLoading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#f0fdf4",
        }}
      >
        <ActivityIndicator size="large" color="#10b981" />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: {
          backgroundColor: "#10b981",
        },
        headerTintColor: "#fff",
        headerTitleStyle: {
          fontWeight: "bold",
        },
        statusBarStyle: "dark",
        headerRight: () => <LanguageToggle style={{ marginRight: 10 }} />,
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          title: t("common.appName"),
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="login"
        options={{
          title: t("auth.login"),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="signup"
        options={{
          title: t("auth.signup"),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="form"
        options={{
          title: t("form.title"),
          headerShown: true,
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <LogoutButton style={{ marginRight: 10 }} />
              <LanguageToggle style={{ marginRight: 10 }} />
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="scan"
        options={{
          title: t("scan.title"),
          headerShown: true,
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <LogoutButton style={{ marginRight: 10 }} />
              <LanguageToggle style={{ marginRight: 10 }} />
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="result"
        options={{
          title: t("result.title"),
          headerShown: true,
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <LogoutButton style={{ marginRight: 10 }} />
              <LanguageToggle style={{ marginRight: 10 }} />
            </View>
          ),
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <RootLayoutNav />
      </AuthProvider>
    </LanguageProvider>
  );
}
