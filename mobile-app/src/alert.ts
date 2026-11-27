import { Alert, AlertButton, Platform } from 'react-native';

// Comme Alert.alert, mais fonctionne aussi dans un navigateur
// (Alert.alert ne fait rien sur le web).
export const showAlert = (title: string, message?: string, buttons?: AlertButton[]) => {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }

  const text = message ? `${title}\n\n${message}` : title;
  const cancel = buttons?.find(b => b.style === 'cancel');
  const action = buttons?.find(b => b.style !== 'cancel');

  if (cancel && action) {
    // Question avec Annuler / Confirmer
    if (window.confirm(text)) {
      action.onPress?.();
    } else {
      cancel.onPress?.();
    }
  } else {
    // Simple message avec un bouton OK
    window.alert(text);
    (action ?? cancel)?.onPress?.();
  }
};
