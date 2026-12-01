import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

class AppTheme {
  static const Color primaryGreen = Color(0xFF0F7A43);
  static const Color primaryGreenMid = Color(0xFF085C30);
  static const Color primaryGreenDark = Color(0xFF063D20);
  static const Color primaryGreenLight = Color(0xFF10B981);
  static const Color primaryGreenBadgeBg = Color(0xFFDCFCE7);
  static const Color primaryGreenBadgeText = Color(0xFF15803D);

  static const Color bgDashboard = Color(0xFFEEF5F1);
  static const Color bgCard = Colors.white;
  static const Color borderCard = Color(0xFFE2E8F0);

  static const Color textPrimary = Color(0xFF1E293B);
  static const Color textSecondary = Color(0xFF64748B);
  static const Color textMuted = Color(0xFF94A3B8);

  static const Color colorPendiente = Color(0xFFF59E0B);
  static const Color colorLibre = Color(0xFF10B981);
  static const Color colorOcupado = Color(0xFFEF4444);
  static const Color colorDocente = Color(0xFF3B82F6);

  static ThemeData get lightTheme {
    return ThemeData(
      useMaterial3: true,
      scaffoldBackgroundColor: bgDashboard,
      colorScheme: ColorScheme.fromSeed(
        seedColor: primaryGreen,
        primary: primaryGreen,
        secondary: primaryGreenMid,
        surface: bgCard,
        error: colorOcupado,
        brightness: Brightness.light,
      ),
      textTheme: GoogleFonts.dmSansTextTheme(),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.white,
        foregroundColor: textPrimary,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: GoogleFonts.dmSans(
          fontSize: 18,
          fontWeight: FontWeight.bold,
          color: textPrimary,
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: primaryGreen,
          foregroundColor: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
          elevation: 0,
        ),
      ),
    );
  }
}
