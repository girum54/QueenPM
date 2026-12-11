import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// Screen 4 · Sprint (design/mobile/Sprint.dc.html).
/// Answers one question: will we make it?
class SprintScreen extends StatelessWidget {
  const SprintScreen({super.key, required this.sprint});

  final Sprint sprint;

  @override
  Widget build(BuildContext context) {
    final daysLeft = sprint.days - sprint.day;
    return ListView(
      padding: EdgeInsets.zero,
      children: [
        ScreenHeader(
          eyebrow: '${sprint.dates} · ${daysLeft == 0 ? 'ends today' : '$daysLeft days left'}',
          title: sprint.name,
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _bigNumber(),
              const SizedBox(height: 12),
              SizedBox(height: 96, child: CustomPaint(painter: _BurndownPainter(sprint))),
              const SizedBox(height: 6),
              Row(
                children: [
                  Text(sprint.startLabel, style: AppText.small.copyWith(fontSize: 11)),
                  const Spacer(),
                  Text(sprint.midLabel, style: AppText.small.copyWith(fontSize: 11)),
                  const Spacer(),
                  Text(sprint.endLabel, style: AppText.small.copyWith(fontSize: 11)),
                ],
              ),
              const SizedBox(height: 12),
              Text(_verdict(), style: AppText.meta),
              const SizedBox(height: 24),
              const SectionLabel('Per person, finished of committed'),
              for (final p in sprint.people) _personRow(p),
              const SizedBox(height: 24),
              const SectionLabel('Epics'),
              for (final e in sprint.epics) ...[hairline, _epicRow(e)],
              hairline,
            ],
          ),
        ),
      ],
    );
  }

  Widget _bigNumber() => Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        spacing: 10,
        children: [
          Text(
            '${sprint.pointsLeft}',
            style: AppText.screenTitle.copyWith(fontSize: 72, height: 0.95, letterSpacing: -3.5),
          ),
          Padding(
            padding: const EdgeInsets.only(bottom: 4),
            child: Text('points left\nof ${sprint.totalPoints} planned', style: AppText.meta.copyWith(fontSize: 15, height: 1.3)),
          ),
        ],
      );

  String _verdict() {
    final ideal = sprint.totalPoints * (1 - sprint.day / sprint.days);
    final gap = sprint.pointsLeft - ideal.round();
    if (gap <= 0) return 'On or ahead of the ideal line.';
    if (sprint.day == sprint.days) return 'The ideal line reaches zero today; ${sprint.pointsLeft} points are still open.';
    return '$gap points behind the ideal line.';
  }

  Widget _personRow(Person p) {
    final (finished, committed) = sprint.pointsWhere((t) => t.owner.name == p.name);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          SizedBox(width: 84, child: Text(p.name, style: AppText.body)),
          const SizedBox(width: 12),
          Expanded(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(2),
              child: LinearProgressIndicator(
                value: committed == 0 ? 0 : finished / committed,
                minHeight: 4,
                color: AppColors.ink,
                backgroundColor: AppColors.track,
              ),
            ),
          ),
          const SizedBox(width: 12),
          SizedBox(
            width: 44,
            child: Text('$finished/$committed', textAlign: TextAlign.right, style: AppText.mono(color: AppColors.ink)),
          ),
        ],
      ),
    );
  }

  Widget _epicRow(String epic) {
    final (finished, committed) = sprint.pointsWhere((t) => t.epic == epic);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Row(
        children: [
          Text(epic, style: AppText.body),
          const Spacer(),
          Text('$finished/$committed', style: AppText.mono(color: AppColors.ink)),
        ],
      ),
    );
  }
}

/// Black line for points left each day, dashed grey for the ideal pace.
class _BurndownPainter extends CustomPainter {
  _BurndownPainter(this.sprint);

  final Sprint sprint;

  @override
  void paint(Canvas canvas, Size size) {
    final total = sprint.totalPoints.toDouble();
    Offset at(double day, double left) => Offset(
          size.width * day / sprint.days,
          4 + (size.height - 8) * (1 - left / total),
        );

    // Baseline.
    canvas.drawLine(Offset(0, size.height - 1), Offset(size.width, size.height - 1), Paint()..color = AppColors.hairline);

    // Ideal: dashed, from everything to zero.
    final dash = Paint()
      ..color = AppColors.faint
      ..strokeWidth = 1;
    final from = at(0, total), to = at(sprint.days.toDouble(), 0);
    const dashes = 48;
    for (var i = 0; i < dashes; i += 2) {
      canvas.drawLine(Offset.lerp(from, to, i / dashes)!, Offset.lerp(from, to, (i + 1) / dashes)!, dash);
    }

    // Actual.
    final points = sprint.burndown;
    final path = Path()..moveTo(at(0, points.first).dx, at(0, points.first).dy);
    for (var d = 1; d < points.length; d++) {
      final p = at(d.toDouble(), points[d]);
      path.lineTo(p.dx, p.dy);
    }
    canvas.drawPath(
      path,
      Paint()
        ..color = AppColors.ink
        ..strokeWidth = 2
        ..style = PaintingStyle.stroke
        ..strokeJoin = StrokeJoin.round
        ..strokeCap = StrokeCap.round,
    );
    final last = at((points.length - 1).toDouble(), points.last);
    canvas.drawCircle(Offset(last.dx - 4, last.dy), 4, Paint()..color = AppColors.ink);
  }

  @override
  bool shouldRepaint(_BurndownPainter old) => old.sprint != sprint;
}
