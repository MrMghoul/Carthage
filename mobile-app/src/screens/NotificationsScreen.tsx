import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useUser } from '../context/UserContext';
import { showAlert } from '../alert';
import { colors, fonts } from '../theme';
import {
  PushPrefs, NO_PREFS, pushSupported, isIosOutsideApp, permissionState,
  getPublicKey, loadPrefs, savePrefs, sendTest,
} from '../push';

interface NotificationsScreenProps {
  navigation: any;
}

// Réglages des notifications de CE téléphone (tout est désactivé au départ)
const NotificationsScreen: React.FC<NotificationsScreenProps> = ({ navigation }) => {
  const { user } = useUser();
  const roles = user?.roles ?? [];
  const canKitchen = roles.includes('cuisine') || !!user?.is_admin;
  const canService = roles.includes('serveur') || !!user?.is_admin;

  const [prefs, setPrefs] = useState<PushPrefs>(NO_PREFS);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [permission, setPermission] = useState(permissionState());

  const supported = pushSupported();
  const iosOutside = isIosOutsideApp();

  useEffect(() => {
    if (!supported) { setLoading(false); return; }
    Promise.all([getPublicKey(), loadPrefs().catch(() => NO_PREFS)])
      .then(([key, saved]) => { setPublicKey(key); setPrefs(saved); })
      .finally(() => setLoading(false));
  }, [supported]);

  const update = async (next: PushPrefs) => {
    if (!publicKey) {
      showAlert('Indisponible', 'Le serveur ne répond pas. Réessayez dans un instant.');
      return;
    }
    setSaving(true);
    try {
      setPrefs(await savePrefs(next, publicKey));
    } catch (e: any) {
      if (e?.message === 'permission') {
        showAlert(
          'Notifications refusées',
          'Autorisez les notifications pour Carthage dans les réglages du téléphone, puis réessayez.'
        );
      } else {
        showAlert('Erreur', 'Impossible d’enregistrer vos choix. Vérifiez la connexion.');
      }
    } finally {
      setPermission(permissionState());
      setSaving(false);
    }
  };

  const toggleKitchen = () => update({ ...prefs, notify_kitchen: !prefs.notify_kitchen });
  // « Mes tables » et « Toutes les tables » s'excluent : on peut en choisir une, ou aucune
  const toggleReadyMine = () =>
    update({ ...prefs, notify_ready_mine: !prefs.notify_ready_mine, notify_ready_all: false });
  const toggleReadyAll = () =>
    update({ ...prefs, notify_ready_all: !prefs.notify_ready_all, notify_ready_mine: false });

  const test = async () => {
    const ok = await sendTest().catch(() => false);
    if (!ok) showAlert('Erreur', 'L’essai n’a pas pu être envoyé.');
  };

  const anyOn = prefs.notify_kitchen || prefs.notify_ready_mine || prefs.notify_ready_all;

  const Option = ({ label, hint, value, onPress }: { label: string; hint: string; value: boolean; onPress: () => void }) => (
    <TouchableOpacity
      style={[styles.option, value && styles.optionOn]}
      onPress={onPress}
      disabled={saving}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value, disabled: saving }}
    >
      <Text style={styles.check}>{value ? '☑' : '☐'}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.optionLabel}>{label}</Text>
        <Text style={styles.optionHint}>{hint}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backBtn}>← Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Notifications</Text>
        <View style={{ width: 84 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>
          Choisissez ce que <Text style={{ fontWeight: '700' }}>ce téléphone</Text> reçoit, même verrouillé
          ou dans la poche. Chaque téléphone a ses propres réglages.
        </Text>

        {!supported ? (
          <View style={styles.infoBox}>
            {iosOutside ? (
              <>
                <Text style={styles.infoTitle}>Ouvrez l’app depuis son icône</Text>
                <Text style={styles.infoText}>
                  Sur iPhone, les notifications ne marchent que dans l’app installée sur l’écran d’accueil :
                  {'\n'}1. Dans Safari, touchez Partager › « Sur l’écran d’accueil ».
                  {'\n'}2. Ouvrez Carthage depuis cette icône, puis revenez ici.
                  {'\n'}Il faut iOS 16.4 ou plus récent.
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.infoTitle}>Non disponible ici</Text>
                <Text style={styles.infoText}>
                  Ce navigateur ne gère pas les notifications. Sur Android, utilisez Chrome ;
                  sur iPhone, l’app installée sur l’écran d’accueil (iOS 16.4 ou plus récent).
                </Text>
              </>
            )}
          </View>
        ) : loading ? (
          <ActivityIndicator style={{ marginTop: 30 }} size="large" color={colors.primary} />
        ) : (
          <>
            {permission === 'denied' && (
              <View style={[styles.infoBox, styles.infoBoxWarn]}>
                <Text style={styles.infoTitle}>Notifications bloquées</Text>
                <Text style={styles.infoText}>
                  Elles ont été refusées sur ce téléphone. Autorisez-les dans les réglages
                  (iPhone : Réglages › Notifications › Carthage ; Android : appui long sur l’icône › Infos sur l’appli).
                </Text>
              </View>
            )}

            {canKitchen && (
              <>
                <Text style={styles.section}>🍲 Cuisine</Text>
                <Option
                  label="Nouveaux bons"
                  hint="Prévenu à chaque commande qui part en cuisine."
                  value={prefs.notify_kitchen}
                  onPress={toggleKitchen}
                />
              </>
            )}

            {canService && (
              <>
                <Text style={styles.section}>🛎️ Service — plats prêts</Text>
                <Option
                  label="Mes tables seulement"
                  hint="Les tables où vous avez pris la commande."
                  value={prefs.notify_ready_mine}
                  onPress={toggleReadyMine}
                />
                <Option
                  label="Toutes les tables"
                  hint="Pour le responsable de salle."
                  value={prefs.notify_ready_all}
                  onPress={toggleReadyAll}
                />
              </>
            )}

            {saving && <ActivityIndicator style={{ marginTop: 12 }} color={colors.primary} />}

            {anyOn && !saving && (
              <TouchableOpacity style={styles.testBtn} onPress={test}>
                <Text style={styles.testText}>Envoyer une notification d’essai</Text>
              </TouchableOpacity>
            )}

            <Text style={styles.footer}>
              Hors service, décochez tout pour ne plus être dérangé. Le son et la vibration suivent
              les réglages du téléphone (mode silencieux, vibreur…).
            </Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.sand },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: colors.ink,
  },
  backBtn: { color: 'white', fontSize: 16, width: 84 },
  title: { fontFamily: fonts.title, fontSize: 22, color: 'white' },
  content: { padding: 20, paddingBottom: 40 },
  intro: { fontSize: 15, color: colors.ink, lineHeight: 21, marginBottom: 8 },
  section: { fontFamily: fonts.title, fontSize: 20, color: colors.ink, marginTop: 18, marginBottom: 10 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 14,
    borderWidth: 2,
    borderColor: colors.sandDark,
    marginBottom: 10,
  },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  check: { fontSize: 24, color: colors.primary },
  optionLabel: { fontSize: 16, fontWeight: '700', color: colors.ink },
  optionHint: { fontSize: 13, color: colors.muted, marginTop: 2 },
  infoBox: {
    marginTop: 14,
    backgroundColor: colors.primaryLight,
    borderRadius: 12,
    padding: 14,
  },
  infoBoxWarn: { backgroundColor: colors.dangerLight },
  infoTitle: { fontSize: 16, fontWeight: '700', color: colors.ink, marginBottom: 6 },
  infoText: { fontSize: 14, color: colors.ink, lineHeight: 21 },
  testBtn: {
    marginTop: 16,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  testText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  footer: { fontSize: 13, color: colors.muted, marginTop: 20, lineHeight: 19 },
});

export default NotificationsScreen;
