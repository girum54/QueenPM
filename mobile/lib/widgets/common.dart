import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../theme.dart';

/// The small circle that fills as a task moves along:
/// empty (To do) → quarter → half → three quarters → full (Done).
///
/// Drawn with a CustomPainter, Flutter's way of drawing shapes directly
/// on a canvas when no ready-made widget fits.
class StatusCircle extends StatelessWidget {
  const StatusCircle(this.status, {super.key, this.size = 14});

  final TaskStatus status;
  final double size;

  @override
  Widget build(BuildContext context) => Semantics(
        label: status.label,
        child: CustomPaint(size: Size.square(size), painter: _StatusPainter(status.progress)),
      );
}

class _StatusPainter extends CustomPainter {
  _StatusPainter(this.progress);

  final double progress;

  @override
  void paint(Canvas canvas, Size size) {
    final center = size.center(Offset.zero);
    final radius = size.width / 2;
    final ink = Paint()..color = AppColors.ink;

    if (progress >= 1) {
      canvas.drawCircle(center, radius, ink);
      return;
    }
    // Outer ring.
    canvas.drawCircle(
      center,
      radius - 0.75,
      Paint()
        ..color = AppColors.ink
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5,
    );
    // Inner pie slice, starting at 12 o'clock and going clockwise.
    if (progress > 0) {
      final inner = Rect.fromCircle(center: center, radius: radius - 3);
      canvas.drawArc(inner, -math.pi / 2, 2 * math.pi * progress, true, ink);
    }
  }

  @override
  bool shouldRepaint(_StatusPainter old) => old.progress != progress;
}

/// Grey line above, big bold title below: the top of every main screen.
class ScreenHeader extends StatelessWidget {
  const ScreenHeader({super.key, required this.eyebrow, required this.title});

  final String eyebrow;
  final String title;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 24, 20, 0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 4,
          children: [
            Text(eyebrow, style: AppText.eyebrow),
            Text(title, style: AppText.screenTitle),
          ],
        ),
      );
}

class SectionLabel extends StatelessWidget {
  const SectionLabel(this.text, {super.key, this.trailing});

  final String text;
  final String? trailing;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 4),
        child: Row(
          children: [
            Text(text, style: AppText.sectionLabel),
            const Spacer(),
            if (trailing != null) Text(trailing!, style: AppText.meta),
          ],
        ),
      );
}

const hairline = Divider(height: 1, thickness: 1, color: AppColors.hairline);

/// The one loud thing in the app: a red tag for real problems.
class ProblemTag extends StatelessWidget {
  const ProblemTag(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
        decoration: BoxDecoration(color: AppColors.problem, borderRadius: BorderRadius.circular(4)),
        child: Text(
          text,
          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, letterSpacing: 0.4, color: Colors.white),
        ),
      );
}
