import 'package:material_ui/material_ui.dart';
import 'package:google_fonts/google_fonts.dart';

/// Every colour in the app. Black, white and greys, plus one red used
/// only for problems (blocked tasks, failed builds). Screens never
/// hard-code a hex value, so restyling is a one-file change.
class AppColors {
  static const background = Color(0xFFFFFFFF);
  static const ink = Color(0xFF0A0A0A);
  static const muted = Color(0xFF6E6E6E); // secondary text, 5:1 on white
  static const hairline = Color(0xFFEAEAEA);
  static const track = Color(0xFFEEEEEE);
  static const faint = Color(0xFFB5B5B5); // decoration only, never text

  static const problem = Color(0xFFC4281C); // tag backgrounds
  static const problemText = Color(0xFFA12117); // red text on white

  /// Behind the phone-width app when it runs in a wide browser window.
  static const desk = Color(0xFFE9E9E9);
}

/// Text styles from the design. Geist for words, Geist Mono for IDs,
/// branches and numbers that line up.
class AppText {
  static TextStyle _geist(double size, {FontWeight weight = FontWeight.w400, Color color = AppColors.ink, double? height, double? spacing}) =>
      GoogleFonts.geist(fontSize: size, fontWeight: weight, color: color, height: height, letterSpacing: spacing);

  static TextStyle mono({double size = 12, Color color = AppColors.muted, FontWeight weight = FontWeight.w400}) =>
      GoogleFonts.geistMono(fontSize: size, color: color, fontWeight: weight);

  static final screenTitle = _geist(34, weight: FontWeight.w600, height: 1.1, spacing: -1);
  static final eyebrow = _geist(13, color: AppColors.muted);
  static final sectionLabel = _geist(13, weight: FontWeight.w500, color: AppColors.muted);
  static final rowTitle = _geist(16, weight: FontWeight.w500, height: 1.35, spacing: -0.15);
  static final meta = _geist(13, color: AppColors.muted);
  static final body = _geist(14);
  static final bodyStrong = _geist(14, weight: FontWeight.w500);
  static final small = _geist(12, color: AppColors.muted);
}

ThemeData buildTheme() {
  final base = ThemeData(
    useMaterial3: true,
    colorScheme: ColorScheme.fromSeed(
      seedColor: AppColors.ink,
      dynamicSchemeVariant: DynamicSchemeVariant.monochrome,
      surface: AppColors.background,
    ),
    scaffoldBackgroundColor: AppColors.background,
    // Taps get a faint grey ripple instead of a tinted one.
    splashColor: AppColors.track,
    highlightColor: AppColors.track.withValues(alpha: 0.5),
  );
  return base.copyWith(
    textTheme: GoogleFonts.geistTextTheme(base.textTheme).apply(bodyColor: AppColors.ink, displayColor: AppColors.ink),
  );
}
