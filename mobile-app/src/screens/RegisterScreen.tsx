import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_URL } from '../config';
import { showAlert } from '../alert';
import { colors } from '../theme';
import Icon from '../components/Icon';
import { Button } from '../components/ui';
import CarthageBrand from '../components/CarthageBrand';
import { Frise, TileBand } from '../components/Zellige';

interface RegisterScreenProps {
  navigation: any;
}

const RegisterScreen: React.FC<RegisterScreenProps> = ({ navigation }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [roles, setRoles] = useState<{ serveur: boolean; cuisine: boolean }>({
    serveur: false,
    cuisine: false,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const toggleRole = (role: 'serveur' | 'cuisine') => {
    setRoles(prev => ({ ...prev, [role]: !prev[role] }));
  };

  const getSelectedRoles = () => {
    const selected: string[] = [];
    if (roles.serveur) selected.push('serveur');
    if (roles.cuisine) selected.push('cuisine');
    return selected;
  };

  const handleRegister = async () => {
    setError('');
    const selectedRoles = getSelectedRoles();

    if (!username.trim() || !password.trim() || !confirmPassword.trim()) {
      setError('Veuillez remplir tous les champs');
      return;
    }

    if (username.trim().length < 3) {
      setError('Le nom d\'utilisateur doit faire au moins 3 caractères');
      return;
    }

    if (password.length < 8) {
      setError('Le mot de passe doit faire au moins 8 caractères');
      return;
    }

    if (password !== confirmPassword) {
      setError('Les mots de passe ne correspondent pas');
      return;
    }

    if (selectedRoles.length === 0) {
      setError('Sélectionnez au moins un rôle');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password, roles: selectedRoles }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Erreur lors de l\'inscription');
        return;
      }

      // Le compte doit être validé par un gérant avant la première connexion
      showAlert(
        'Demande envoyée',
        data.message || 'Un gérant doit valider votre compte avant votre première connexion.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <TileBand height={44} />
      <Frise />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Text style={styles.backButtonText}>‹ Retour</Text>
          </TouchableOpacity>

          <CarthageBrand subtitle="Créer un compte pour rejoindre l'équipe" />

          <View style={styles.form}>

            {/* Champ username */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Nom d'utilisateur</Text>
              <TextInput
                style={styles.input}
                placeholder="ex: jean_dupont"
                placeholderTextColor={colors.placeholder}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {/* Champ mot de passe */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Mot de passe</Text>
              <TextInput
                style={styles.input}
                placeholder="8 caractères minimum"
                placeholderTextColor={colors.placeholder}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />
            </View>

            {/* Confirmation mot de passe */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Confirmer le mot de passe</Text>
              <TextInput
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor={colors.placeholder}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
              />
            </View>

            {/* Sélection des rôles (cases à cocher, plusieurs possibles) */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Rôle(s) — Plusieurs possible</Text>
              <View style={styles.roleSelector}>
                <TouchableOpacity
                  style={[styles.roleOption, roles.serveur && styles.roleOptionSelected]}
                  onPress={() => toggleRole('serveur')}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: roles.serveur }}
                >
                  <Icon name="service" size={22} color={roles.serveur ? colors.primary : colors.muted} />
                  <Text style={[styles.roleText, roles.serveur && styles.roleTextSelected]}>
                    Service
                  </Text>
                  <Icon name="check" size={20} color={roles.serveur ? colors.primary : 'transparent'} strokeWidth={2.6} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.roleOption, roles.cuisine && styles.roleOptionSelected]}
                  onPress={() => toggleRole('cuisine')}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: roles.cuisine }}
                >
                  <Icon name="chef" size={22} color={roles.cuisine ? colors.primary : colors.muted} />
                  <Text style={[styles.roleText, roles.cuisine && styles.roleTextSelected]}>
                    Cuisine
                  </Text>
                  <Icon name="check" size={20} color={roles.cuisine ? colors.primary : 'transparent'} strokeWidth={2.6} />
                </TouchableOpacity>
              </View>
            </View>

            {error !== '' && (
              <Text style={styles.errorText}>{error}</Text>
            )}

            <Button label="Créer le compte" variant="success" onPress={handleRegister} loading={loading} height={52} style={{ marginTop: 10 }} />

            <TouchableOpacity
              style={styles.loginLink}
              onPress={() => navigation.goBack()}
            >
              <Text style={styles.loginLinkText}>
                Déjà un compte ? <Text style={styles.loginLinkBold}>Se connecter</Text>
              </Text>
            </TouchableOpacity>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <Frise />
      <TileBand height={44} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.sand,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 30,
    paddingBottom: 40,
  },
  backButton: {
    marginTop: 10,
    marginBottom: 20,
  },
  backButtonText: {
    fontSize: 16,
    color: colors.primary,
    fontWeight: '600',
  },
  form: {
    width: '100%',
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 8,
  },
  input: {
    backgroundColor: 'white',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.ink,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
    borderWidth: 1,
    borderColor: colors.sandDark,
  },
  roleSelector: {
    flexDirection: 'row',
    gap: 12,
  },
  roleOption: {
    flex: 1,
    backgroundColor: 'white',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  roleOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  roleEmoji: {
    fontSize: 30,
    marginBottom: 6,
  },
  roleText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.muted,
  },
  roleTextSelected: {
    color: colors.primary,
  },
  checkmark: {
    fontSize: 16,
    marginTop: 4,
  },
  errorText: {
    color: colors.danger,
    fontSize: 14,
    marginBottom: 15,
    textAlign: 'center',
  },
  registerButton: {
    backgroundColor: colors.success,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 5,
    shadowColor: colors.success,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  registerButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  loginLink: {
    marginTop: 20,
    alignItems: 'center',
  },
  loginLinkText: {
    fontSize: 15,
    color: colors.muted,
  },
  loginLinkBold: {
    color: colors.primary,
    fontWeight: '600',
  },
});

export default RegisterScreen;
