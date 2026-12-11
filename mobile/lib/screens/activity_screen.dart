import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../theme.dart';
import '../widgets/common.dart';

enum _Source { all, github, web }

/// Screen 5 · Activity (design/mobile/Activity.dc.html).
/// The task log: what happened, where it came from, when.
class ActivityScreen extends StatefulWidget {
  const ActivityScreen({super.key, required this.sprint});

  final Sprint sprint;

  @override
  State<ActivityScreen> createState() => _ActivityScreenState();
}

class _ActivityScreenState extends State<ActivityScreen> {
  _Source _source = _Source.all;

  bool _shows(ActivityEvent e) => switch (_source) {
        _Source.all => true,
        // CI results come from GitHub too.
        _Source.github => e.source == EventSource.github || e.source == EventSource.ci,
        _Source.web => e.source == EventSource.web,
      };

  @override
  Widget build(BuildContext context) {
    final events = widget.sprint.activity.where(_shows).toList();
    return ListView(
      padding: EdgeInsets.zero,
      children: [
        ScreenHeader(eyebrow: 'Task log · ${widget.sprint.name}', title: 'Activity'),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: AppColors.hairline))),
          child: Row(
            spacing: 20,
            children: [
              _tab('All', _Source.all),
              _tab('GitHub', _Source.github),
              _tab('Web', _Source.web),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SectionLabel('Today'),
              for (final e in events) ...[hairline, _EventRow(e)],
              hairline,
            ],
          ),
        ),
      ],
    );
  }

  Widget _tab(String label, _Source source) {
    final selected = source == _source;
    return InkWell(
      onTap: () => setState(() => _source = source),
      child: Container(
        padding: EdgeInsets.only(top: 12, bottom: selected ? 10 : 12),
        decoration: BoxDecoration(
          border: selected ? const Border(bottom: BorderSide(color: AppColors.ink, width: 2)) : null,
        ),
        child: Text(
          label,
          style: AppText.body.copyWith(
            fontWeight: selected ? FontWeight.w600 : FontWeight.w400,
            color: selected ? AppColors.ink : AppColors.muted,
          ),
        ),
      ),
    );
  }
}

class _EventRow extends StatelessWidget {
  const _EventRow(this.event);

  final ActivityEvent event;

  @override
  Widget build(BuildContext context) {
    final headline = AppText.body.copyWith(fontSize: 15, height: 1.35);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 52,
            child: Align(
              alignment: Alignment.topLeft,
              child: event.source == EventSource.ci
                  ? ProblemTag(event.source.tag)
                  : Padding(padding: const EdgeInsets.only(top: 3), child: Text(event.source.tag, style: AppText.mono(size: 11))),
            ),
          ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 3,
              children: [
                // Text.rich mixes styles in one paragraph: the middle part is bold.
                Text.rich(
                  TextSpan(
                    style: headline,
                    children: [
                      TextSpan(text: event.before),
                      TextSpan(
                        text: event.emphasis,
                        style: TextStyle(
                          fontWeight: FontWeight.w600,
                          color: event.isProblem ? AppColors.problemText : AppColors.ink,
                        ),
                      ),
                      TextSpan(text: event.after),
                    ],
                  ),
                ),
                Text(event.detail, style: AppText.meta),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Padding(padding: const EdgeInsets.only(top: 3), child: Text(event.time, style: AppText.small)),
        ],
      ),
    );
  }
}
