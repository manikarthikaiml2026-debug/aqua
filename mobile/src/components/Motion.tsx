import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { COLORS, FONTS } from '../theme';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

interface FadeInViewProps {
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  offset?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Smooth entrance animation (fade + subtle upward slide).
 */
export function FadeInView({
  children,
  delay = 0,
  duration = 380,
  offset = 12,
  style,
}: FadeInViewProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(offset)).current;

  useEffect(() => {
    opacity.setValue(0);
    translateY.setValue(offset);
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [delay, duration, offset, opacity, translateY]);

  return (
    <Animated.View style={[{ opacity, transform: [{ translateY }] }, style]}>
      {children}
    </Animated.View>
  );
}

interface ScalePressableProps extends Omit<PressableProps, 'style'> {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
}

/**
 * Tactile spring-scaled pressable for buttons, chips, and interactive rows.
 */
export function ScalePressable({
  children,
  style,
  scaleTo = 0.965,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: ScalePressableProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (value: number) => {
    Animated.spring(scale, {
      toValue: value,
      useNativeDriver: USE_NATIVE_DRIVER,
      speed: 28,
      bounciness: 5,
    }).start();
  };

  return (
    <Pressable
      disabled={disabled}
      onPressIn={(e) => {
        if (!disabled) animateTo(scaleTo);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        animateTo(1);
        onPressOut?.(e);
      }}
      {...rest}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

interface PulseDotProps {
  color?: string;
  size?: number;
}

/**
 * Smooth pulsing live status beacon (ring + solid core).
 */
export function PulseDot({ color = '#15803D', size = 7 }: PulseDotProps) {
  const ringScale = useRef(new Animated.Value(1)).current;
  const ringOpacity = useRef(new Animated.Value(0.65)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.parallel([
        Animated.timing(ringScale, {
          toValue: 2.25,
          duration: 1400,
          easing: Easing.out(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(ringOpacity, {
          toValue: 0,
          duration: 1400,
          easing: Easing.out(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [ringOpacity, ringScale]);

  return (
    <View
      style={{
        width: size * 2.2,
        height: size * 2.2,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity: ringOpacity,
          transform: [{ scale: ringScale }],
        }}
      />
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

/**
 * Smooth subtle cross-fade / pop whenever `triggerKey` changes (e.g., switching chart count/range).
 */
export function TransitionView({
  triggerKey,
  children,
  style,
}: {
  triggerKey: string | number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const opacity = useRef(new Animated.Value(0.35)).current;
  const translateY = useRef(new Animated.Value(6)).current;

  useEffect(() => {
    opacity.setValue(0.25);
    translateY.setValue(6);
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [triggerKey, opacity, translateY]);

  return (
    <Animated.View style={[{ opacity, transform: [{ translateY }] }, style]}>
      {children}
    </Animated.View>
  );
}

const LOADER_MESSAGES = [
  'Fetching live prawn rates…',
  'Loading price trends…',
  'Preparing market desk…',
  'Almost ready…',
];

/**
 * Engaging MK Aqua full-screen loader:
 * - Expanding ocean water ripple rings
 * - Rotating cyan orbital ring with a swimming prawn icon
 * - Gently rocking MK Aqua brand logo
 * - Cycling status message + animated dots
 */
export function AquaLoader({ message }: { message?: string }) {
  const spin = useRef(new Animated.Value(0)).current;
  const reverseSpin = useRef(new Animated.Value(0)).current;
  const rock = useRef(new Animated.Value(0)).current;
  const ripple1 = useRef(new Animated.Value(0)).current;
  const ripple2 = useRef(new Animated.Value(0)).current;
  const dotPulse = useRef(new Animated.Value(0)).current;
  const [msgIdx, setMsgIdx] = useState(0);

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 2400,
        easing: Easing.linear,
        useNativeDriver: USE_NATIVE_DRIVER,
      })
    );
    const reverseLoop = Animated.loop(
      Animated.timing(reverseSpin, {
        toValue: 1,
        duration: 3800,
        easing: Easing.linear,
        useNativeDriver: USE_NATIVE_DRIVER,
      })
    );
    const rockLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(rock, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(rock, {
          toValue: -1,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(rock, {
          toValue: 0,
          duration: 600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    const mkRipple = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 2200,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 0,
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ])
      );
    const r1 = mkRipple(ripple1, 0);
    const r2 = mkRipple(ripple2, 1100);
    const dots = Animated.loop(
      Animated.sequence([
        Animated.timing(dotPulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(dotPulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );

    spinLoop.start();
    reverseLoop.start();
    rockLoop.start();
    r1.start();
    r2.start();
    dots.start();

    const timer = setInterval(() => {
      setMsgIdx((prev) => (prev + 1) % LOADER_MESSAGES.length);
    }, 1800);

    return () => {
      spinLoop.stop();
      reverseLoop.stop();
      rockLoop.stop();
      r1.stop();
      r2.stop();
      dots.stop();
      clearInterval(timer);
    };
  }, [dotPulse, reverseSpin, ripple1, ripple2, rock, spin]);

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const counterRotate = reverseSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['360deg', '0deg'],
  });
  const logoRotate = rock.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-6deg', '0deg', '6deg'],
  });
  const logoScale = rock.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [0.97, 1.03, 0.97],
  });

  const renderRipple = (val: Animated.Value) => {
    const scale = val.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.9] });
    const opacity = val.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.4, 0] });
    return (
      <Animated.View
        style={{
          position: 'absolute',
          width: 112,
          height: 112,
          borderRadius: 56,
          borderWidth: 2,
          borderColor: COLORS.goldSoft,
          opacity,
          transform: [{ scale }],
        }}
      />
    );
  };

  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: COLORS.bg,
        paddingHorizontal: 24,
      }}
    >
      <View style={{ width: 170, height: 170, alignItems: 'center', justifyContent: 'center' }}>
        {renderRipple(ripple1)}
        {renderRipple(ripple2)}

        {/* Outer counter-rotating dashed track */}
        <Animated.View
          style={{
            position: 'absolute',
            width: 146,
            height: 146,
            transform: [{ rotate: counterRotate }],
          }}
        >
          <Svg width={146} height={146} viewBox="0 0 146 146">
            <Circle
              cx={73}
              cy={73}
              r={68}
              stroke="#CBE7F5"
              strokeWidth={2}
              strokeDasharray="6 8"
              fill="none"
            />
          </Svg>
        </Animated.View>

        {/* Primary rotating orbital arc with swimming prawn badge */}
        <Animated.View
          style={{
            position: 'absolute',
            width: 128,
            height: 128,
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ rotate }],
          }}
        >
          <Svg width={128} height={128} viewBox="0 0 128 128">
            <Circle
              cx={64}
              cy={64}
              r={56}
              stroke={COLORS.accent}
              strokeWidth={4}
              strokeDasharray="110 250"
              strokeLinecap="round"
              fill="none"
            />
            <Circle
              cx={64}
              cy={64}
              r={56}
              stroke={COLORS.primary}
              strokeWidth={4}
              strokeDasharray="48 312"
              strokeDashoffset={-180}
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
          {/* Orbiting prawn icon at the top of the rotating ring */}
          <View
            style={{
              position: 'absolute',
              top: -4,
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: COLORS.primary,
              borderWidth: 2,
              borderColor: '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Svg width={16} height={16} viewBox="0 0 24 24">
              {/* Stylized curved prawn silhouette */}
              <Path
                d="M19 6c-3-1-6 0-8 2-2.5 2.5-3 6-1.5 9 .5 1 1.5 1.5 2.5 1.5 1.2 0 2.2-.8 2.5-2 .3-1.2-.4-2.2-1.2-2.8-.6-.4-.8-1.1-.4-1.8.6-1 2-1.4 3.3-1 1.2.4 2 1.2 2.4 2.2.3-2.5-.3-4.6-1.6-6.1z"
                fill="#38BDF8"
              />
              <Path
                d="M11 8C8 7 5 8 4 10"
                stroke="#FFFFFF"
                strokeWidth={1.6}
                strokeLinecap="round"
                fill="none"
              />
              <Circle cx={12.5} cy={8.5} r={1} fill="#FFFFFF" />
            </Svg>
          </View>
        </Animated.View>

        {/* Center gently rocking MK Aqua logo */}
        <Animated.View
          style={{
            width: 82,
            height: 82,
            borderRadius: 24,
            backgroundColor: '#FFFFFF',
            borderWidth: 2,
            borderColor: COLORS.border,
            overflow: 'hidden',
            transform: [{ rotate: logoRotate }, { scale: logoScale }],
            ...(Platform.OS === 'web'
              ? ({ boxShadow: '0 8px 24px rgba(13, 59, 102, 0.16)' } as ViewStyle)
              : { elevation: 4 }),
          }}
        >
          <Image
            source={require('../../assets/logo.jpg')}
            style={{ width: '100%', height: '100%' }}
            resizeMode="cover"
          />
        </Animated.View>
      </View>

      <Text
        style={{
          marginTop: 18,
          fontSize: 18,
          fontWeight: '800',
          color: COLORS.primaryDark,
          letterSpacing: -0.2,
          fontFamily: Platform.OS === 'web' ? undefined : FONTS.extraBold,
        }}
      >
        MK Aqua
      </Text>
      <Text
        style={{
          marginTop: 6,
          fontSize: 13.5,
          fontWeight: '600',
          color: COLORS.textMuted,
          textAlign: 'center',
          fontFamily: Platform.OS === 'web' ? undefined : FONTS.semiBold,
        }}
      >
        {message || LOADER_MESSAGES[msgIdx]}
      </Text>

      {/* Smooth bouncing dots */}
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 12 }}>
        {[0, 1, 2].map((i) => {
          const opacity = dotPulse.interpolate({
            inputRange: [0, 0.5, 1],
            outputRange: i === 1 ? [0.35, 1, 0.35] : [1, 0.35, 1],
          });
          return (
            <Animated.View
              key={i}
              style={{
                width: 7,
                height: 7,
                borderRadius: 3.5,
                backgroundColor: i === 1 ? COLORS.accent : COLORS.primary,
                opacity,
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

/**
 * Subtle metallic gold gleam sweeping slowly along a thin crest border line.
 */
export function GoldShimmerLine({ height = 2.5 }: { height?: number }) {
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(slide, {
          toValue: 1,
          duration: 3200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.delay(900),
        Animated.timing(slide, {
          toValue: 0,
          duration: 0,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [slide]);

  const translateX = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [-180, 420],
  });

  return (
    <View
      style={{
        height,
        width: '100%',
        backgroundColor: '#C59B27',
        overflow: 'hidden',
      }}
    >
      <Animated.View
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          width: 140,
          backgroundColor: '#FEF08A',
          opacity: 0.72,
          transform: [{ translateX }],
        }}
      />
    </View>
  );
}

/**
 * Diagonal soft light-sweep overlay for primary luxury CTA buttons.
 */
export function GoldSheenOverlay() {
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1400),
        Animated.timing(sweep, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.delay(2200),
        Animated.timing(sweep, {
          toValue: 0,
          duration: 0,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [sweep]);

  const translateX = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-120, 260],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: -12,
        bottom: -12,
        width: 52,
        backgroundColor: 'rgba(254, 240, 138, 0.24)',
        transform: [{ translateX }, { rotate: '22deg' }],
      }}
    />
  );
}

/**
 * Crisp micro-staggered entrance for individual table rows.
 */
export function StaggeredRow({
  index,
  children,
}: {
  index: number;
  children: React.ReactNode;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateX = useRef(new Animated.Value(-8)).current;

  useEffect(() => {
    const delay = Math.min(index * 28, 280);
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 280,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(translateX, {
        toValue: 0,
        duration: 280,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [index, opacity, translateX]);

  return (
    <Animated.View style={{ opacity, transform: [{ translateX }] }}>
      {children}
    </Animated.View>
  );
}
