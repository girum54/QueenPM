// Reads the sprint from the backend (GET /mobile/sprint) and turns the
// JSON into the app's models. Read-only: the app never sends changes.

import 'dart:convert';

import 'package:http/http.dart' as http;

import 'config.dart';
import 'models.dart';

class ApiException implements Exception {
  ApiException(this.message);
  final String message;
  @override
  String toString() => message;
}

Future<Sprint> fetchSprint() async {
  final http.Response res;
  try {
    res = await http
        .get(Uri.parse('$apiUrl/mobile/sprint'), headers: {'Authorization': 'Bearer $viewToken'})
        .timeout(const Duration(seconds: 15));
  } catch (_) {
    throw ApiException("Can't reach the server at $apiUrl.");
  }
  if (res.statusCode == 401) throw ApiException('The view token was refused.');
  if (res.statusCode == 404) throw ApiException('There is no active sprint.');
  if (res.statusCode != 200) throw ApiException('The server answered ${res.statusCode}.');
  return sprintFromJson(jsonDecode(res.body) as Map<String, dynamic>, now: DateTime.now());
}

/// Separate from fetching so tests can feed it JSON directly.
Sprint sprintFromJson(Map<String, dynamic> j, {required DateTime now}) {
  final s = j['sprint'] as Map<String, dynamic>;
  final start = DateTime.parse(s['startDate'] as String).toLocal();
  final end = DateTime.parse(s['endDate'] as String).toLocal();
  final days = s['days'] as int;
  final mid = start.add(Duration(days: days ~/ 2));

  return Sprint(
    name: s['name'] as String,
    team: j['project'] as String,
    dates: '${_dayMonth(start)} – ${_dayMonth(end)}',
    day: s['day'] as int,
    days: days,
    startLabel: _dayMonth(start),
    midLabel: _dayMonth(mid),
    endLabel: _dayMonth(end),
    tasks: [for (final t in j['tasks'] as List) _task(t as Map<String, dynamic>)],
    activity: [for (final e in j['activity'] as List) _event(e as Map<String, dynamic>, now)],
    burndownPoints: [
      for (final v in j['burndown'] as List)
        if (v != null) (v as num).toDouble(),
    ],
  );
}

Task _task(Map<String, dynamic> t) {
  final pr = t['pr'] as Map<String, dynamic>?;
  final due = t['due'] as String?;
  return Task(
    id: t['code'] as String,
    title: t['title'] as String,
    epic: t['epic'] as String,
    points: t['points'] as int,
    status: TaskStatus.values.byName(t['status'] as String),
    owner: Person(t['owner'] as String),
    due: due == null ? null : _weekdayDayMonth(DateTime.parse(due).toLocal()),
    branch: t['branch'] as String?,
    blockedReason: t['blockedReason'] as String?,
    pr: pr == null
        ? null
        : PullRequest(
            number: pr['number'] as int,
            title: pr['title'] as String,
            target: pr['target'] as String,
            summary: pr['summary'] as String,
            url: pr['url'] as String?,
            added: pr['added'] as int,
            removed: pr['removed'] as int,
          ),
    subtasks: [
      for (final s in t['subtasks'] as List) Subtask(s['title'] as String, done: s['done'] as bool),
    ],
  );
}

ActivityEvent _event(Map<String, dynamic> e, DateTime now) {
  return ActivityEvent(
    source: EventSource.values.byName(e['source'] as String),
    before: e['before'] as String,
    emphasis: e['emphasis'] as String,
    after: e['after'] as String,
    detail: e['detail'] as String,
    time: _when(DateTime.parse(e['at'] as String).toLocal(), now),
    isProblem: e['isProblem'] as bool,
  );
}

const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const _weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

String _dayMonth(DateTime d) => '${d.day} ${_months[d.month - 1]}';
String _weekdayDayMonth(DateTime d) => '${_weekdays[d.weekday - 1]} ${_dayMonth(d)}';

/// "11:20" today, "Tue" this week, "24 Nov" before that.
String _when(DateTime at, DateTime now) {
  final today = DateTime(now.year, now.month, now.day);
  if (!at.isBefore(today)) return '${_two(at.hour)}:${_two(at.minute)}';
  if (today.difference(at).inDays < 6) return _weekdays[at.weekday - 1];
  return _dayMonth(at);
}

String _two(int n) => n.toString().padLeft(2, '0');
