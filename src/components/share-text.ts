import { Alert, Platform, Share } from 'react-native';

// Sharing and messages that work on the website too: there Alert does nothing and Share fails where the browser
// has no share sheet (most computers), so a message is shown with window.alert and text is copied instead.
const web = Platform.OS === 'web' && typeof window !== 'undefined';

export function notify(message: string) {
  if (web) window.alert(message);
  else Alert.alert(message);
}

export function confirmThen(message: string, yes: string, cancel: string, onYes: () => void) {
  if (web) {
    if (window.confirm(message)) onYes();
    return;
  }
  Alert.alert(message, undefined, [
    { text: cancel, style: 'cancel' },
    { text: yes, style: 'destructive', onPress: onYes },
  ]);
}

// The share sheet with a message; on a computer's browser the message is copied and `copied` is shown
export function shareText(message: string, copied: string) {
  if (web) {
    if (typeof navigator.share === 'function') {
      navigator.share({ text: message }).catch((error: { name?: string }) => {
        if (error?.name !== 'AbortError') copyText(message, copied);
      });
    } else copyText(message, copied);
    return;
  }
  Share.share({ message }).catch(() => {
    // share sheet dismissed
  });
}

function copyText(message: string, copied: string) {
  const fallback = () => window.prompt('', message);
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(message).then(() => window.alert(copied), fallback);
  else fallback();
}
