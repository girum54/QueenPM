import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'config.dart';
import 'models.dart';
import 'sample_data.dart';
import 'screens/home_shell.dart';
import 'theme.dart';

// Every Flutter app starts here: runApp() takes the root widget.
void main() {
  runApp(const QueenPmApp());
}

/// The root widget. MaterialApp sets up theme, navigation and text
/// direction for everything below it.
class QueenPmApp extends StatelessWidget {
  const QueenPmApp({super.key, this.sprint});

  /// Show this sprint instead of loading one (tests, sample mode).
  final Sprint? sprint;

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
      home: sprint != null
          ? HomeShell(sprint: sprint!)
          : usesBackend
              ? const _Loader()
              : const HomeShell(sprint: sampleSprint),
    );
  }
}

/// Loads the sprint from the backend, with a quiet loading and error state.
class _Loader extends StatefulWidget {
  const _Loader();

  @override
  State<_Loader> createState() => _LoaderState();
}

class _LoaderState extends State<_Loader> {
  late Future<Sprint> _sprint = fetchSprint();

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Sprint>(
      future: _sprint,
      builder: (context, snap) {
        if (snap.hasData) {
          return HomeShell(sprint: snap.data!, onRefresh: () async {
            final next = await fetchSprint();
            setState(() => _sprint = Future.value(next));
          });
        }
        return Scaffold(
          body: Center(
            child: snap.hasError
                ? Column(
                    mainAxisSize: MainAxisSize.min,
                    spacing: 16,
                    children: [
                      Text(snap.error.toString(), style: AppText.meta, textAlign: TextAlign.center),
                      OutlinedButton(
                        onPressed: () => setState(() => _sprint = fetchSprint()),
                        child: const Text('Try again'),
                      ),
                    ],
                  )
                : Text('Loading…', style: AppText.meta),
          ),
        );
      },
    );
  }
}
