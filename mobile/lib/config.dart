// Settings passed in at build time, so nothing secret lives in the code:
//
//   flutter run -d edge --dart-define=API_URL=http://localhost:3001/api
//     --dart-define=VIEW_TOKEN=<MOBILE_VIEW_TOKEN from backend/.env> --dart-define=ME=Girum
//
// With no API_URL the app shows the built-in sample sprint.

const apiUrl = String.fromEnvironment('API_URL');
const viewToken = String.fromEnvironment('VIEW_TOKEN');

/// Whose tasks "Mine" shows, until the app has a login.
const meName = String.fromEnvironment('ME', defaultValue: 'Girum');

bool get usesBackend => apiUrl.isNotEmpty;
