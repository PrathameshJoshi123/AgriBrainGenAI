import { useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Dimensions,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { LanguageToggle } from "../components/LanguageToggle";

const { width } = Dimensions.get("window");

const slides = [
  {
    image: "https://img.icons8.com/color/480/camera.png",
    titleKey: "onboarding.slide1.title",
    subtitleKey: "onboarding.slide1.subtitle",
  },
  {
    image: "https://img.icons8.com/color/480/test-tube.png",
    titleKey: "onboarding.slide2.title",
    subtitleKey: "onboarding.slide2.subtitle",
  },
  {
    image: "https://img.icons8.com/color/480/rupee.png",
    titleKey: "onboarding.slide3.title",
    subtitleKey: "onboarding.slide3.subtitle",
  },
];

export default function Index() {
  const router = useRouter();
  const { t } = useTranslation();
  const [currentSlide, setCurrentSlide] = useState(0);
  const scrollViewRef = useRef<ScrollView>(null);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const slideIndex = Math.round(event.nativeEvent.contentOffset.x / width);
    setCurrentSlide(slideIndex);
  };

  const handleGetStarted = () => {
    router.push("/login");
  };

  return (
    <View style={styles.container}>
      {/* Language Toggle */}
      <LanguageToggle style={styles.languageToggle} />

      {/* Carousel */}
      <ScrollView
        ref={scrollViewRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleScroll}
        style={styles.carousel}
      >
        {slides.map((slide, index) => (
          <View key={index} style={styles.slide}>
            <View style={styles.imageContainer}>
              <Image source={{ uri: slide.image }} style={styles.image} />
            </View>
            <Text style={styles.title}>{t(slide.titleKey)}</Text>
            <Text style={styles.subtitle}>{t(slide.subtitleKey)}</Text>
          </View>
        ))}
      </ScrollView>

      {/* Bottom Section */}
      <View style={styles.bottomContainer}>
        {/* Dot Indicators */}
        <View style={styles.dotsContainer}>
          {slides.map((_, index) => (
            <View
              key={index}
              style={[
                styles.dot,
                currentSlide === index ? styles.activeDot : styles.inactiveDot,
              ]}
            />
          ))}
        </View>

        {/* Get Started Button (only on last slide) */}
        {currentSlide === slides.length - 1 && (
          <TouchableOpacity
            style={styles.getStartedButton}
            onPress={handleGetStarted}
          >
            <Text style={styles.getStartedText}>
              {t("onboarding.getStarted")}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f0fdf4",
  },
  languageToggle: {
    position: "absolute",
    top: 50,
    right: 20,
  },
  carousel: {
    flex: 1,
  },
  slide: {
    width: width,
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
    paddingTop: 80,
  },
  imageContainer: {
    width: 200,
    height: 200,
    backgroundColor: "#fff",
    borderRadius: 100,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 40,
    elevation: 5,
    shadowColor: "#10b981",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  image: {
    width: 120,
    height: 120,
    resizeMode: "contain",
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#10b981",
    marginBottom: 16,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 18,
    color: "#059669",
    textAlign: "center",
    lineHeight: 26,
    paddingHorizontal: 20,
  },
  bottomContainer: {
    paddingBottom: 60,
    alignItems: "center",
  },
  dotsContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 30,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginHorizontal: 6,
  },
  activeDot: {
    backgroundColor: "#10b981",
    width: 28,
    borderRadius: 5,
  },
  inactiveDot: {
    backgroundColor: "#a7f3d0",
  },
  getStartedButton: {
    backgroundColor: "#10b981",
    paddingHorizontal: 60,
    paddingVertical: 18,
    borderRadius: 30,
    elevation: 5,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  getStartedText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "bold",
  },
});
