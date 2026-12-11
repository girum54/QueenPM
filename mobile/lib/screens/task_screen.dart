import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// Screen 2 · Task detail (design/mobile/Task.dc.html).
///
/// Read-only: status, owner, points, GitHub and subtasks. There are no
/// buttons that change anything; the only control is Back.
class TaskScreen extends StatelessWidget {
  const TaskScreen(this.task, {super.key});

  final Task task;

  @override
  Widget build(BuildContext context) {
    // Open subtasks first, then the finished ones.
    final subtasks = [...task.subtasks.where((s) => !s.done), ...task.subtasks.where((s) => s.done)];

    return Scaffold(
      appBar: AppBar(
        backgroundColor: AppColors.background,
        surfaceTintColor: Colors.transparent,
        titleSpacing: 0,
        title: Text('${task.id} · ${task.epic}', style: AppText.mono(size: 13)),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 32),
        children: [
          Text(
            task.title,
            style: AppText.screenTitle.copyWith(fontSize: 26, height: 1.2, letterSpacing: -0.6),
          ),
          if (task.isBlocked) ...[
            const SizedBox(height: 14),
            Row(
              spacing: 8,
              children: [
                const ProblemTag('BLOCKED'),
                Flexible(child: Text(task.blockedReason!, style: AppText.body.copyWith(color: AppColors.problemText))),
              ],
            ),
          ],
          const SizedBox(height: 28),
          hairline,
          _Fact(
            'Status',
            Row(
              mainAxisSize: MainAxisSize.min,
              spacing: 8,
              children: [StatusCircle(task.status), Text(task.status.label, style: AppText.bodyStrong)],
            ),
          ),
          hairline,
          _Fact('Owner', Text(task.owner.name, style: AppText.bodyStrong)),
          hairline,
          _Fact(
            task.due == null ? 'Points' : 'Points · due',
            Text([task.points, if (task.due != null) task.due].join(' · '), style: AppText.bodyStrong),
          ),
          hairline,
          const SizedBox(height: 28),
          _GitHub(task),
          if (subtasks.isNotEmpty) ...[
            const SizedBox(height: 28),
            SectionLabel('Subtasks', trailing: '${task.subtasksDone} of ${task.subtasks.length}'),
            for (final s in subtasks) ...[hairline, _SubtaskLine(s)],
          ],
        ],
      ),
    );
  }
}

class _Fact extends StatelessWidget {
  const _Fact(this.label, this.value);

  final String label;
  final Widget value;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(children: [Text(label, style: AppText.body.copyWith(color: AppColors.muted)), const Spacer(), value]),
      );
}

class _GitHub extends StatelessWidget {
  const _GitHub(this.task);

  final Task task;

  /// What will move this task next, from the GitHub status flow.
  String get _nextMove => switch (task.status) {
        TaskStatus.todo => 'Moves to In progress when a branch or commit names ${task.id}.',
        TaskStatus.inProgress => 'Moves to Review when a PR naming ${task.id} is opened.',
        TaskStatus.review => 'Moves to Stage by itself when merged.',
        TaskStatus.stage => 'Moves to Done when merged to main, or accepted at the demo.',
        TaskStatus.done => 'Merged to main.',
      };

  @override
  Widget build(BuildContext context) {
    final pr = task.pr;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 6,
      children: [
        const SectionLabel('GitHub'),
        if (pr != null) ...[
          Text('PR #${pr.number} · ${pr.title}', style: AppText.rowTitle),
          Text(
            [
              '${task.branch ?? '?'} → ${pr.target}',
              if (pr.added > 0 || pr.removed > 0) '+${_thousands(pr.added)} −${_thousands(pr.removed)}',
            ].join(' · '),
            style: AppText.mono(),
          ),
          Text(pr.summary, style: AppText.body),
        ] else
          Text(task.branch ?? 'No branch yet', style: task.branch == null ? AppText.body : AppText.mono(size: 13, color: AppColors.ink)),
        Text(_nextMove, style: AppText.meta),
      ],
    );
  }

  static String _thousands(int n) => n.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+$)'), (_) => ',');
}

class _SubtaskLine extends StatelessWidget {
  const _SubtaskLine(this.subtask);

  final Subtask subtask;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 11),
        child: Row(
          spacing: 12,
          children: [
            subtask.done
                ? const Icon(Icons.check_circle, size: 16, color: AppColors.muted, semanticLabel: 'Done')
                : const StatusCircle(TaskStatus.todo, size: 14),
            Expanded(
              child: Text(
                subtask.title,
                style: AppText.body.copyWith(fontSize: 15, color: subtask.done ? AppColors.muted : AppColors.ink),
              ),
            ),
          ],
        ),
      );
}
