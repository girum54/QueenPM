import 'models.dart';

// Fake data shaped like the design (design/mobile), so the screens can be
// built before the app talks to the backend. Later this file goes away
// and the sprint comes from the API. Totals, counts and the per-person
// numbers are all worked out from these tasks, not typed in.

const girum = Person('Girum');
const surafel = Person('Surafel');
const samrawit = Person('Samrawit');
const hana = Person('Hana');
const abenezer = Person('Abenezer');

/// Who "Mine" is about, until there is a login.
const me = girum;

const sampleSprint = Sprint(
  name: 'Sprint 3',
  team: 'Underwriting',
  dates: '24 Nov – 7 Dec',
  day: 10,
  days: 10,
  startLabel: '24 Nov',
  midLabel: '30 Nov',
  endLabel: '7 Dec',
  burndownShape: [0, 0, 0.13, 0.2, 0.37, 0.44, 0.59, 0.64, 0.7, 0.85, 1],
  tasks: [
    // ---- In progress
    Task(
      id: 'A4',
      title: 'Merge the 0057 commission tables',
      epic: 'Placement',
      points: 3,
      status: TaskStatus.inProgress,
      owner: girum,
      due: 'today, 4:00 standup',
      branch: 'feat/0057-commission-tables',
      waitingNote: 'Abenezer is waiting on this for D1 and D2.',
    ),
    Task(
      id: 'B2',
      title: 'Named members and dependents',
      epic: 'Policy register',
      points: 5,
      status: TaskStatus.inProgress,
      owner: girum,
      branch: 'feat/named-members',
      subtasks: [
        Subtask('Members table', done: true),
        Subtask('Dependents table', done: true),
        Subtask('Add member form', done: true),
        Subtask('Relationship types', done: true),
        Subtask('Member list on policy page', done: true),
        Subtask('Import members from Excel'),
        Subtask('Premium per member'),
        Subtask('Print schedule'),
      ],
    ),
    Task(
      id: 'D2',
      title: 'Finance screens: Financials tab, commission statement, overview, rates',
      epic: 'Finance',
      points: 4,
      status: TaskStatus.inProgress,
      owner: abenezer,
      blockedReason: 'Waiting on D1, commission API shapes',
    ),
    Task(
      id: 'B4',
      title: 'Insured schedule, Fire: properties and subject matter',
      epic: 'Policy register',
      points: 5,
      status: TaskStatus.inProgress,
      owner: samrawit,
      subtasks: [
        Subtask('Schedule table', done: true),
        Subtask('Add property form', done: true),
        Subtask('Subject matter per property'),
        Subtask('Sum insured totals'),
        Subtask('Import from Excel'),
        Subtask('Print view'),
      ],
    ),

    // ---- Review
    Task(
      id: 'A2',
      title: 'Placement API and steps: final terms, letter, premium, receipt and bind',
      epic: 'Placement',
      points: 7,
      status: TaskStatus.review,
      owner: surafel,
      due: 'Fri 27 Nov',
      branch: 'feat/placement-steps',
      pr: PullRequest(
        number: 121,
        title: 'placed, receipt and bind endpoints',
        target: 'stage',
        summary: "4 of 4 checks passed. Waiting for Abenezer's review.",
        added: 1284,
        removed: 212,
      ),
      subtasks: [
        Subtask('Bind creates one draft policy per cover'),
        Subtask('Step row and history on the Bids page'),
        Subtask('Transitions checked on the server', done: true),
        Subtask('Placed step with final terms', done: true),
        Subtask('Placement letter PDF', done: true),
        Subtask('Premium and receipt endpoints', done: true),
        Subtask('Receipt upload', done: true),
      ],
    ),
    Task(
      id: 'B7',
      title: 'Product and class settings',
      epic: 'Policy register',
      points: 3,
      status: TaskStatus.review,
      owner: girum,
      branch: 'feat/product-settings',
      pr: PullRequest(
        number: 126,
        title: 'product and class settings',
        target: 'stage',
        summary: 'Approved, ready to merge.',
      ),
    ),

    // ---- To do
    Task(id: 'D1', title: 'Commission API: statement and rates', epic: 'Finance', points: 3, status: TaskStatus.todo, owner: abenezer),
    Task(id: 'T1', title: 'Run test cases 1–4', epic: 'Testing', points: 2, status: TaskStatus.todo, owner: surafel),

    // ---- Stage
    Task(id: 'A3', title: 'Asset classes and risk surveys', epic: 'Placement', points: 5, status: TaskStatus.stage, owner: samrawit, branch: 'feat/asset-classes'),
    Task(id: 'B9', title: 'Policy documents upload', epic: 'Policy register', points: 4, status: TaskStatus.stage, owner: hana),
    Task(id: 'C3', title: 'Commission statement PDF', epic: 'Finance', points: 4, status: TaskStatus.stage, owner: abenezer),

    // ---- Done
    Task(id: 'A1', title: 'All tables and migrations', epic: 'Placement', points: 3, status: TaskStatus.done, owner: girum),
    Task(id: 'A5', title: 'Rate seeds', epic: 'Placement', points: 2, status: TaskStatus.done, owner: girum),
    Task(id: 'B1', title: 'Policy register list', epic: 'Policy register', points: 5, status: TaskStatus.done, owner: samrawit),
    Task(id: 'B3', title: 'Policy detail page', epic: 'Policy register', points: 3, status: TaskStatus.done, owner: hana),
    Task(id: 'B6', title: 'Endorsement types', epic: 'Policy register', points: 2, status: TaskStatus.done, owner: hana),
    Task(id: 'C1', title: 'Commission rates table', epic: 'Finance', points: 3, status: TaskStatus.done, owner: abenezer),
    Task(id: 'C2', title: 'Commission calculation', epic: 'Finance', points: 5, status: TaskStatus.done, owner: abenezer),
    Task(id: 'D3', title: 'Finance overview API', epic: 'Finance', points: 3, status: TaskStatus.done, owner: hana),
  ],
  activity: [
    ActivityEvent(source: EventSource.github, before: 'A3 moved to ', emphasis: 'Stage', detail: 'PR #118 merged · Samrawit', time: '11:20'),
    ActivityEvent(source: EventSource.web, before: 'T1 cases 1–4 went to ', emphasis: 'Surafel', detail: 'Reassigned by Girum', time: '10:58'),
    ActivityEvent(source: EventSource.github, before: 'A2 moved to ', emphasis: 'Review', detail: 'PR #121 opened · Surafel', time: '10:42'),
    ActivityEvent(
      source: EventSource.ci,
      before: '',
      emphasis: 'Build failed',
      after: ' on PR #119, B5 stays in Review',
      detail: 'web build · Hana',
      time: '09:15',
      isProblem: true,
    ),
    ActivityEvent(source: EventSource.web, before: 'D2 marked ', emphasis: 'blocked', detail: 'Waiting on D1 shapes · Abenezer', time: '09:02', isProblem: true),
  ],
);
