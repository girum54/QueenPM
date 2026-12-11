// Checks that the backend's /mobile/sprint JSON becomes the app's models.

import 'package:flutter_test/flutter_test.dart';

import 'package:queenpm_mobile/api.dart';
import 'package:queenpm_mobile/models.dart';

void main() {
  final json = <String, dynamic>{
    'project': 'QueenPM',
    'sprint': {
      'name': 'Sprint 4',
      'goal': null,
      'startDate': '2026-12-07T00:00:00.000',
      'endDate': '2026-12-20T00:00:00.000',
      'day': 5,
      'days': 14,
    },
    'people': ['Girum'],
    'tasks': [
      {
        'id': 'uuid-1',
        'code': 'A2',
        'title': 'Placement API',
        'epic': 'Placement',
        'points': 5,
        'status': 'review',
        'owner': 'Girum',
        'due': '2026-12-11T00:00:00.000',
        'branch': 'feat/a2-placement',
        'pr': {
          'number': 121,
          'title': 'placed, receipt and bind endpoints',
          'url': 'https://github.com/x/y/pull/121',
          'target': 'stage',
          'summary': '4 of 4 checks passed.',
          'added': 1204,
          'removed': 212,
        },
        'blockedReason': null,
        'subtasks': [
          {'title': 'Bind endpoint', 'done': true},
          {'title': 'Receipt PDF', 'done': false},
        ],
      },
      {
        'id': 'uuid-2',
        'code': 'B1',
        'title': 'Named members',
        'epic': 'General',
        'points': 3,
        'status': 'done',
        'owner': 'Unassigned',
        'due': null,
        'branch': null,
        'pr': null,
        'blockedReason': 'Waiting on A2',
        'subtasks': [],
      },
    ],
    'activity': [
      {
        'source': 'github',
        'before': 'A2 moved to ',
        'emphasis': 'Review',
        'after': '',
        'detail': 'PR #121 opened · Girum',
        'at': '2026-12-11T09:30:00.000',
        'isProblem': false,
      },
      {
        'source': 'ci',
        'before': '',
        'emphasis': 'Build failed',
        'after': ' on PR #121',
        'detail': 'web build',
        'at': '2026-12-08T15:00:00.000',
        'isProblem': true,
      },
    ],
    'burndown': [8, 8, 8, 6, 5, 5, null, null],
  };

  final sprint = sprintFromJson(json, now: DateTime(2026, 12, 11, 12));

  test('sprint header fields', () {
    expect(sprint.name, 'Sprint 4');
    expect(sprint.team, 'QueenPM');
    expect(sprint.dates, '7 Dec – 20 Dec');
    expect((sprint.day, sprint.days), (5, 14));
  });

  test('tasks keep their code, status, PR and subtasks', () {
    final a2 = sprint.tasks.first;
    expect(a2.id, 'A2');
    expect(a2.status, TaskStatus.review);
    expect(a2.due, 'Fri 11 Dec');
    expect(a2.pr!.number, 121);
    expect(a2.pr!.url, 'https://github.com/x/y/pull/121');
    expect(a2.subtasksDone, 1);
    expect(sprint.tasks.last.isBlocked, isTrue);
  });

  test('points and burndown come from the data', () {
    expect(sprint.totalPoints, 8);
    expect(sprint.pointsLeft, 5);
    expect(sprint.burndown, [8, 8, 8, 6, 5, 5]);
  });

  test('activity times read as today, or the weekday', () {
    expect(sprint.activity.first.time, '09:30');
    expect(sprint.activity.last.time, 'Tue');
    expect(sprint.activity.last.source, EventSource.ci);
  });
}
