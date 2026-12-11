// Tests for the sprint numbers the screens show. These check the maths
// (points finished, points left, per-person totals) without drawing any UI,
// so they run fast and don't need fonts from the network.

import 'package:flutter_test/flutter_test.dart';

import 'package:queenpm_mobile/models.dart';
import 'package:queenpm_mobile/sample_data.dart';

void main() {
  const sprint = sampleSprint;

  test('finished and left add up to the total', () {
    expect(sprint.finishedPoints + sprint.pointsLeft, sprint.totalPoints);
  });

  test('Stage and Done count as finished, nothing else does', () {
    final finished = sprint.tasks.where((t) => t.status.isFinished).map((t) => t.status).toSet();
    expect(finished, {TaskStatus.stage, TaskStatus.done});
  });

  test('burndown starts at the total and ends at points left', () {
    expect(sprint.burndown.first, sprint.totalPoints);
    expect(sprint.burndown.last, sprint.pointsLeft);
  });

  test('per-person totals cover every task exactly once', () {
    final sum = sprint.people.fold(0, (s, p) => s + sprint.pointsWhere((t) => t.owner.name == p.name).$2);
    expect(sum, sprint.totalPoints);
  });
}
