import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/task_row.dart';

/// Screen 1 · Board (design/mobile/Main.dc.html).
///
/// A StatefulWidget, because it remembers two choices the user makes
/// while looking: which column is open and whose tasks to show. Neither
/// changes any task; they only change the view. setState() redraws.
class BoardScreen extends StatefulWidget {
  const BoardScreen({super.key, required this.sprint});

  final Sprint sprint;

  @override
  State<BoardScreen> createState() => _BoardScreenState();
}

class _BoardScreenState extends State<BoardScreen> {
  TaskStatus _column = TaskStatus.inProgress;
  Person? _person; // null = everyone

  @override
  Widget build(BuildContext context) {
    final sprint = widget.sprint;
    final visible = sprint.tasks.where((t) => _person == null || t.owner.name == _person!.name).toList();
    final inColumn = visible.where((t) => t.status == _column).toList();
    final (finished, committed) = sprint.pointsWhere((t) => _person == null || t.owner.name == _person!.name);

    // CustomScrollView lets the header scroll away with the list.
    return CustomScrollView(
      slivers: [
        SliverToBoxAdapter(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              ScreenHeader(eyebrow: '${sprint.name} · Day ${sprint.day} of ${sprint.days}', title: 'Board'),
              const SizedBox(height: 24),
              _columnTabs(visible),
              _summaryLine(finished, committed),
            ],
          ),
        ),
        if (inColumn.isEmpty)
          SliverFillRemaining(
            hasScrollBody: false,
            child: Center(child: Text('Nothing in ${_column.label}', style: AppText.meta)),
          )
        else
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
            sliver: SliverList.separated(
              itemCount: inColumn.length,
              separatorBuilder: (_, _) => hairline,
              itemBuilder: (_, i) => TaskRow(inColumn[i]),
            ),
          ),
      ],
    );
  }

  /// Five big counts that double as the column tabs.
  Widget _columnTabs(List<Task> visible) => Container(
        margin: const EdgeInsets.symmetric(horizontal: 20),
        decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: AppColors.hairline))),
        child: Row(
          children: [
            for (final s in TaskStatus.values)
              Expanded(
                child: _CountTab(
                  count: visible.where((t) => t.status == s).length,
                  label: s.label,
                  selected: s == _column,
                  onTap: () => setState(() => _column = s),
                ),
              ),
          ],
        ),
      );

  Widget _summaryLine(int finished, int committed) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: 20),
        child: SizedBox(
          height: 48,
          child: Row(
            children: [
              Text('$finished of $committed points finished', style: AppText.meta),
              const Spacer(),
              // A menu of people. Picking one filters the view; nothing is saved.
              PopupMenuButton<Person?>(
                tooltip: 'Show tasks for',
                color: AppColors.background,
                onSelected: (p) => setState(() => _person = p),
                itemBuilder: (_) => [
                  const PopupMenuItem(value: null, child: Text('Everyone')),
                  for (final p in widget.sprint.people) PopupMenuItem(value: p, child: Text(p.name)),
                ],
                child: SizedBox(
                  height: 44,
                  child: Row(
                    spacing: 4,
                    children: [
                      Text(_person?.name ?? 'Everyone', style: AppText.bodyStrong.copyWith(fontSize: 13)),
                      const Icon(Icons.expand_more, size: 16, color: AppColors.ink),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      );
}

class _CountTab extends StatelessWidget {
  const _CountTab({required this.count, required this.label, required this.selected, required this.onTap});

  final int count;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = selected ? AppColors.ink : AppColors.muted;
    return Semantics(
      selected: selected,
      button: true,
      label: '$count $label',
      child: InkWell(
        onTap: onTap,
        child: Container(
          padding: EdgeInsets.only(bottom: selected ? 10 : 12),
          decoration: BoxDecoration(
            border: selected ? const Border(bottom: BorderSide(color: AppColors.ink, width: 2)) : null,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 2,
            children: [
              Text(
                '$count',
                style: AppText.screenTitle.copyWith(
                  fontSize: 24,
                  fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
                  color: color,
                ),
              ),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.fade,
                softWrap: false,
                style: AppText.small.copyWith(color: color, fontWeight: selected ? FontWeight.w600 : FontWeight.w400),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
