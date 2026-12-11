// The data the app shows. Plain Dart classes, no Flutter here.
//
// The app is view-only: nothing here has methods that change a task.
// Tasks change in GitHub or the QueenPM web app; the phone reflects it.
//
// Dart basics on show:
// - `enum` with fields (enhanced enums): each status carries its label.
// - `final` fields + a `const` constructor: objects that never change.
// - `?` after a type means "may be null" (null safety).
// - getters (`get`) compute values from other fields.

enum TaskStatus {
  todo('To do', 0),
  inProgress('In progress', 0.25),
  review('Review', 0.5),
  stage('Stage', 0.75),
  done('Done', 1);

  const TaskStatus(this.label, this.progress);
  final String label;

  /// How full the status circle is drawn: empty for To do, full for Done.
  final double progress;

  /// Stage and Done count as finished: the work is merged.
  bool get isFinished => this == stage || this == done;
}

class Person {
  const Person(this.name);

  final String name;
}

class Subtask {
  const Subtask(this.title, {this.done = false});

  final String title;
  final bool done;
}

class PullRequest {
  const PullRequest({
    required this.number,
    required this.title,
    required this.target,
    required this.summary,
    this.url,
    this.added = 0,
    this.removed = 0,
  });

  final int number;
  final String title;
  final String target; // the branch it merges into, e.g. "stage"
  final String summary; // e.g. "4 of 4 checks passed. Waiting for Abenezer's review."
  final String? url; // link to the PR on GitHub
  final int added;
  final int removed;
}

class Task {
  const Task({
    required this.id,
    required this.title,
    required this.epic,
    required this.points,
    required this.status,
    required this.owner,
    this.due,
    this.branch,
    this.pr,
    this.blockedReason,
    this.waitingNote,
    this.subtasks = const [],
  });

  final String id; // e.g. "A2", the ID branches and PRs mention
  final String title;
  final String epic;
  final int points;
  final TaskStatus status;
  final Person owner;
  final String? due; // e.g. "Fri 27 Nov"
  final String? branch; // null = no branch yet
  final PullRequest? pr;
  final String? blockedReason; // null = not blocked (blocked is a flag, not a column)
  final String? waitingNote; // who is waiting on this task, if anyone
  final List<Subtask> subtasks;

  bool get isBlocked => blockedReason != null;
  int get subtasksDone => subtasks.where((s) => s.done).length;
}

enum EventSource {
  github('GH'),
  web('WEB'),
  ci('CI');

  const EventSource(this.tag);
  final String tag;
}

/// One line in the Activity log.
class ActivityEvent {
  const ActivityEvent({
    required this.source,
    required this.before,
    required this.emphasis,
    this.after = '',
    required this.detail,
    required this.time,
    this.isProblem = false,
  });

  final EventSource source;

  // The headline is three parts so the middle one can be bold:
  // "A3 moved to " + "Stage" + "".
  final String before;
  final String emphasis;
  final String after;

  final String detail; // grey second line
  final String time;
  final bool isProblem; // failed builds and blockers show in red
}

class Sprint {
  const Sprint({
    required this.name,
    required this.team,
    required this.dates,
    required this.day,
    required this.days,
    required this.tasks,
    required this.activity,
    this.burndownShape = const [],
    this.burndownPoints,
    required this.startLabel,
    required this.midLabel,
    required this.endLabel,
  });

  final String name; // "Sprint 3"
  final String team; // "Underwriting"
  final String dates; // "24 Nov – 7 Dec"
  final int day;
  final int days;
  final List<Task> tasks;
  final List<ActivityEvent> activity;

  /// Fraction of the way from "everything left" to "what's left now",
  /// one value per day so far. Real history will come from the backend.
  final List<double> burndownShape;

  /// Real points left at the end of each day so far, from the backend.
  /// When set, used instead of burndownShape.
  final List<double>? burndownPoints;
  final String startLabel, midLabel, endLabel;

  int get totalPoints => tasks.fold(0, (sum, t) => sum + t.points);
  int get finishedPoints => tasks.where((t) => t.status.isFinished).fold(0, (sum, t) => sum + t.points);
  int get pointsLeft => totalPoints - finishedPoints;

  /// Points left at the end of each day, ending at today's real number.
  List<double> get burndown =>
      burndownPoints ??
      [for (final f in burndownShape) totalPoints - f * (totalPoints - pointsLeft)];

  List<Person> get people {
    final seen = <String, Person>{};
    for (final t in tasks) {
      seen.putIfAbsent(t.owner.name, () => t.owner);
    }
    return seen.values.toList();
  }

  List<String> get epics => tasks.map((t) => t.epic).toSet().toList();

  /// (finished, committed) points for anything you can filter tasks by.
  (int, int) pointsWhere(bool Function(Task) test) {
    final mine = tasks.where(test);
    final committed = mine.fold(0, (sum, t) => sum + t.points);
    final finished = mine.where((t) => t.status.isFinished).fold(0, (sum, t) => sum + t.points);
    return (finished, committed);
  }
}
