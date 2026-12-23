import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { createAlhanStyles, goBackOrHome, ScreenShell } from '@/components/alhan-ui';
import { successFeedback } from '@/components/haptics';
import { SectionHeader } from '@/components/lists';
import { notify } from '@/components/share-text';
import { classroomWords, createClassroomStyles as createStyles } from '@/components/classroom-ui';
import { classPath } from '@/constants/site';
import { cleanCode, fetchClassroom, getClassCode, isCode } from '@/hooks/class-codes';
import { useAlhanColors, useThemedStyles } from '@/hooks/use-alhan-colors';
import { Classroom, createClassroom, useJoined, useTeaching } from '@/hooks/use-classrooms';
import { updateSettings, useSettings } from '@/hooks/use-settings';

// Learn > Classroom: the classrooms the person teaches (each opens to assign hymns and share its link) and the
// ones they have joined from a link
export default function ClassroomsScreen() {
  const settings = useSettings();
  const lang = settings.language;
  const t = classroomWords[lang];
  const rtl = lang === 'ar';
  const shared = useThemedStyles(createAlhanStyles);
  const styles = useThemedStyles(createStyles);
  const colors = useAlhanColors();
  const rowDirection = rtl ? shared.rowReverse : shared.row;
  const textAlign = rtl ? shared.alignRight : shared.alignLeft;
  const teaching = useTeaching();
  const joined = useJoined();
  const [making, setMaking] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [opening, setOpening] = useState(false);

  // A class code typed in: the classroom it holds opens on its page, to join
  const joinWithCode = async () => {
    const typed = cleanCode(code);
    if (!isCode(typed)) return notify(t.badCode);
    if (opening) return;
    setOpening(true);
    const found = await fetchClassroom(typed);
    setOpening(false);
    if (found === 'missing') return notify(t.codeMissing);
    if (!found) return notify(t.noInternet);
    successFeedback();
    setCode('');
    router.push({ pathname: '/class', params: { c: found.id, n: found.name, t: found.teacher, h: found.h, k: found.code } });
  };

  const make = () => {
    if (!name.trim() || !settings.studentName.trim()) return notify(t.needName);
    successFeedback();
    const id = createClassroom(name, settings.studentName);
    // A code straight away (when there is internet), so students can join with it and show on the class list
    getClassCode(id);
    setMaking(false);
    setName('');
    router.push({ pathname: '/classroom/[id]', params: { id } });
  };

  const row = (c: Classroom, i: number, onPress: () => void, sub: string) => (
    <Pressable
      key={c.id}
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, rowDirection, i > 0 && styles.divider, pressed && styles.pressed]}>
      <View style={shared.rowTextWrap}>
        <Text style={[styles.name, textAlign]}>{c.name}</Text>
        <Text style={[styles.sub, textAlign]}>{sub}</Text>
      </View>
      <Text style={styles.sub}>{rtl ? '‹' : '›'}</Text>
    </Pressable>
  );

  const field = (value: string, onChange: (v: string) => void, placeholder: string) => (
    <View style={[shared.searchField, rowDirection]}>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        autoCorrect={false}
        accessibilityLabel={placeholder}
        style={[shared.searchInput, textAlign]}
      />
    </View>
  );

  return (
    <ScreenShell lang={lang} title={t.title} subtitle={t.subtitle} onBack={goBackOrHome}>
      <Text style={[styles.hint, textAlign]}>{t.hint}</Text>

      <SectionHeader title={t.teaching} />
      {teaching.length ? (
        <View style={styles.group}>
          {teaching.map((c, i) => row(c, i, () => router.push({ pathname: '/classroom/[id]', params: { id: c.id } }), t.hymns(c.items.length)))}
        </View>
      ) : null}
      {making ? (
        <View style={[styles.group, styles.form]}>
          {field(name, setName, t.name)}
          {field(settings.studentName, (studentName) => updateSettings({ studentName }), t.you)}
          <View style={[rowDirection, { gap: 8 }]}>
            <Pressable
              onPress={make}
              accessibilityRole="button"
              style={({ pressed }) => [shared.controlButton, shared.playAllButton, { flex: 1 }, pressed && shared.pressed]}>
              <Text style={[shared.controlText, shared.playAllText]}>{t.create}</Text>
            </Pressable>
            <Pressable
              onPress={() => setMaking(false)}
              accessibilityRole="button"
              style={({ pressed }) => [shared.controlButton, styles.button, pressed && shared.pressed]}>
              <Text style={shared.controlText}>{t.cancel}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          onPress={() => setMaking(true)}
          accessibilityRole="button"
          style={({ pressed }) => [shared.controlButton, styles.button, shared.playAllButton, { marginBottom: 8 }, pressed && shared.pressed]}>
          <Text style={[shared.controlText, shared.playAllText]}>{t.make}</Text>
        </Pressable>
      )}

      <SectionHeader title={t.joined} />
      <View style={[styles.group, styles.form]}>
        <Text style={[styles.name, textAlign]}>{t.joinWithCode}</Text>
        <View style={[rowDirection, { gap: 8, alignItems: 'center' }]}>
          <View style={[shared.searchField, rowDirection, { flex: 1 }]}>
            <TextInput
              value={code}
              onChangeText={setCode}
              placeholder={t.codePlaceholder}
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              autoCapitalize="characters"
              maxLength={12}
              returnKeyType="go"
              onSubmitEditing={joinWithCode}
              accessibilityLabel={t.joinWithCode}
              style={[shared.searchInput, textAlign]}
            />
          </View>
          <Pressable
            onPress={joinWithCode}
            disabled={opening}
            accessibilityRole="button"
            style={({ pressed }) => [shared.controlButton, styles.button, shared.playAllButton, { minWidth: 80 }, pressed && shared.pressed]}>
            {opening ? <ActivityIndicator color={colors.onGold} /> : <Text style={[shared.controlText, shared.playAllText]}>{t.joinCode}</Text>}
          </Pressable>
        </View>
      </View>
      {joined.length ? (
        <View style={styles.group}>
          {joined.map((c, i) => row(c, i, () => router.push(`/${classPath(c)}` as never), `${t.of(c.teacher)} · ${t.hymns(c.items.length)}`))}
        </View>
      ) : (
        <Text style={[styles.hint, textAlign]}>{t.noneJoined}</Text>
      )}
    </ScreenShell>
  );
}
