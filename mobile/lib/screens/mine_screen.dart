import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../sample_data.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/task_row.dart';
import 'task_screen.dart';

/// Screen 3 · Mine (design/mobile/MyTasks.dc.html).
/// Answers one question: what am I working on next?
class MineScreen extends StatelessWidget {
  const MineScreen({super.key, required this.sprint});

  final Sprint sprint;

  @override
  Widget build(BuildContext context) {
    final mine = sprint.tasks.where((t) => t.owner.name == me.name).toList();
    final open = mine.where((t) => !t.status.isFinished).toList();
    final finished = mine.where((t) => t.status.isFinished).toList();
    final committed = mine.fold(0, (sum, t) => sum + t.points);

    // "Next up" is the open task someone is waiting on, else the first open one.
    final next = open.where((t) => t.waitingNote != null).firstOrNull ?? open.firstOrNull;
    final rest = open.where((t) => t != next).toList();

    return ListView(
      padding: EdgeInsets.zero,
      children: [
        ScreenHeader(eyebrow: '${me.name} · $committed points this sprint', title: 'Mine'),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (next != null) _NextUp(next) else Text('Nothing open. Nice.', style: AppText.meta),
              if (rest.isNotEmpty) ...[
                const SizedBox(height: 32),
                const SectionLabel('Also on you'),
                for (final t in rest) ...[hairline, TaskRow(t, showOwner: false)],
                hairline,
              ],
              const SizedBox(height: 24),
              Text('${finished.length} finished this sprint', style: AppText.meta.copyWith(fontSize: 14)),
            ],
          ),
        ),
      ],
    );
  }
}

/// The one black block on this screen.
class _NextUp extends StatelessWidget {
  const _NextUp(this.task);

  final Task task;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.ink,
      borderRadius: BorderRadius.circular(20),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        splashColor: Colors.white10,
        highlightColor: Colors.white10,
        onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => TaskScreen(task))),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 10,
            children: [
              Text(
                ['Next up', if (task.due != null) 'due ${task.due}'].join(' · '),
                style: AppText.meta.copyWith(color: AppColors.faint),
              ),
              Text(
                task.title,
                style: AppText.screenTitle.copyWith(fontSize: 22, height: 1.25, letterSpacing: -0.4, color: Colors.white),
              ),
              if (task.waitingNote != null)
                Text(task.waitingNote!, style: AppText.body.copyWith(color: const Color(0xFFD4D4D4))),
              Text(
                '${task.id} · ${task.points} pts · ${task.status.label.toLowerCase()}',
                style: AppText.mono(color: AppColors.faint),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
