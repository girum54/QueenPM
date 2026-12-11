import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../screens/task_screen.dart';
import '../theme.dart';
import 'common.dart';

/// One task in a list: status circle, title, grey details.
/// No card or box; rows are separated by hairlines. Tapping opens the
/// task, which is the only thing a row does.
class TaskRow extends StatelessWidget {
  const TaskRow(this.task, {super.key, this.showOwner = true});

  final Task task;
  final bool showOwner;

  @override
  Widget build(BuildContext context) {
    final details = [
      if (showOwner) task.owner.name,
      '${task.points} pts',
      if (task.subtasks.isNotEmpty) '${task.subtasksDone} of ${task.subtasks.length} done',
      if (task.branch == null && task.status == TaskStatus.inProgress) 'no branch yet',
    ].join(' · ');

    return InkWell(
      onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => TaskScreen(task))),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 18),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 14,
          children: [
            Padding(padding: const EdgeInsets.only(top: 3), child: StatusCircle(task.status)),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: 6,
                children: [
                  Text(task.title, style: AppText.rowTitle),
                  if (task.isBlocked)
                    Row(
                      spacing: 8,
                      children: [
                        const ProblemTag('BLOCKED'),
                        Flexible(
                          child: Text(task.blockedReason!, style: AppText.meta.copyWith(color: AppColors.problemText)),
                        ),
                      ],
                    ),
                  Text(details, style: AppText.meta),
                  Text(
                    [task.id, if (task.branch != null) task.branch!].join('  ·  '),
                    style: AppText.mono(),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
