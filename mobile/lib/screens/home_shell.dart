import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../theme.dart';
import 'activity_screen.dart';
import 'board_screen.dart';
import 'mine_screen.dart';
import 'sprint_screen.dart';

/// The frame around the four main screens, with the text-only bottom bar.
///
/// IndexedStack keeps every screen alive, so switching tabs doesn't lose
/// where you were (the board's open column, for example).
class HomeShell extends StatefulWidget {
  const HomeShell({super.key, required this.sprint, this.onRefresh});

  final Sprint sprint;

  /// Pull down on any screen to reload from the backend (null in sample mode).
  final Future<void> Function()? onRefresh;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _tab = 0;
  static const _labels = ['Board', 'Mine', 'Sprint', 'Activity'];

  Widget _refreshable(Widget child) => widget.onRefresh == null
      ? child
      : RefreshIndicator(color: AppColors.ink, onRefresh: widget.onRefresh!, child: child);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: _refreshable(
          IndexedStack(
            index: _tab,
            children: [
              BoardScreen(sprint: widget.sprint),
              MineScreen(sprint: widget.sprint),
              SprintScreen(sprint: widget.sprint),
              ActivityScreen(sprint: widget.sprint),
            ],
          ),
        ),
      ),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.hairline))),
        child: SafeArea(
          top: false,
          child: SizedBox(
            height: 56,
            child: Row(
              children: [
                for (var i = 0; i < _labels.length; i++)
                  Expanded(
                    child: Semantics(
                      selected: i == _tab,
                      button: true,
                      child: InkWell(
                        onTap: () => setState(() => _tab = i),
                        child: Center(
                          child: Text(
                            _labels[i],
                            style: AppText.body.copyWith(
                              fontWeight: i == _tab ? FontWeight.w600 : FontWeight.w400,
                              color: i == _tab ? AppColors.ink : AppColors.muted,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
