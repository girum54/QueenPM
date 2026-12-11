import 'package:material_ui/material_ui.dart';

import 'models.dart';
import 'sample_data.dart';
import 'screens/home_shell.dart';
import 'theme.dart';

// Every Flutter app starts here: runApp() takes the root widget.
void main() {
  runApp(const QueenPmApp(sprint: sampleSprint));
}

/// The root widget. MaterialApp sets up theme, navigation and text
/// direction for everything below it.
class QueenPmApp extends StatelessWidget {
  const QueenPmApp({super.key, required this.sprint});

  final Sprint sprint;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'QueenPM',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      // In a wide browser window, keep the app phone-sized and centred,
      // like the 390 px frames in the design. On a phone this does nothing.
      builder: (context, child) => ColoredBox(
        color: AppColors.desk,
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 430),
            child: child,
          ),
        ),
      ),
      home: HomeShell(sprint: sprint),
    );
  }
}
