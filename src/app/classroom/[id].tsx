import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Share, Text, TextInput, View } from 'react-native';

import { createAlhanStyles, goBackOrHome, ScreenShell, withCopticFont, withoutNumber } from '@/components/alhan-ui';
import { classroomWords, createClassroomStyles } from '@/components/classroom-ui';
import { successFeedback, tapFeedback } from '@/components/haptics';
import { useHymnSearch } from '@/components/hymn-search';
import { hymnTrack } from '@/components/hymn-tracks';
import { SectionHeader } from '@/components/lists';
import { classWebUrl } from '@/constants/site';
import { displayTitle } from '@/data/arabic-titles';
import { titleLines } from '@/data/hymn-titles';
import { Hymn } from '@/data/hymns';
import { useAlhanColors, useThemedStyles } from '@/hooks/use-alhan-colors';
import { assignHymn, deleteClassroom, unassignHymn, updateClassroom, useTeaching } from '@/hooks/use-classrooms';
import { findHymn } from '@/hooks/use-playlist';
import { AppLanguage, useSettings } from '@/hooks/use-settings';

// The language a hymn is assigned in: the one its recording is sung in (Coptic first), else its first
const assignedLanguage = (hymn: Hymn, lang: AppLanguage) => hymnTrack(hymn, lang)?.language ?? hymn.versions[0]?.language ?? 'coptic';

// A classroom, for its teacher: its name, the hymns assigned (found and added from a search), and its link to share
export default function ClassroomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const settings = useSettings();
  const lang = settings.language;
  const t = classroomWords[lang];
  const rtl = lang === 'ar';
  const shared = useThemedStyles(createAlhanStyles);
  const styles = useThemedStyles(createClassroomStyles);
  const colors = useAlhanColors();
  const rowDirection = rtl ? shared.rowReverse : shared.row;
  const textAlign = rtl ? shared.alignRight : shared.alignLeft;
  const classroom = useTeaching().find((c) => c.id === id);
  const [query, setQuery] = useState('');
  const { results } = useHymnSearch(query, 20);

  if (!classroom) {
    return (
      <ScreenShell lang={lang} title={t.title} onBack={goBackOrHome}>
        {null}
      </ScreenShell>
    );
  }

  const share = () => {
    if (!classroom.items.length) return Alert.alert(t.needHymns);
    tapFeedback();
    Share.share({ message: t.invite(classroom.name, classroom.teacher, classWebUrl(classroom)) }).catch(() => {});
  };
  const remove = () =>
    Alert.alert(t.deleteSure, undefined, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: () => {
          deleteClassroom(classroom.id);
          goBackOrHome();
        },
      },
    ]);

  const field = (label: string, value: string, onChange: (v: string) => void) => (
    <View style={{ gap: 4 }}>
      <Text style={[styles.sub, textAlign]}>{label}</Text>
      <View style={[shared.searchField, rowDirection]}>
        <TextInput
          value={value}
          onChangeText={onChange}
          autoCorrect={false}
          accessibilityLabel={label}
          placeholderTextColor={colors.muted}
          style={[shared.searchInput, textAlign]}
        />
      </View>
    </View>
  );

  const hymnName = (hymn: Hymn) => {
    const { main, coptic } = titleLines(hymn, lang, settings.titleStyle);
    return (
      <View style={shared.rowTextWrap}>
        <Text style={[styles.name, textAlign]}>{withCopticFont(main)}</Text>
        {coptic ? <Text style={[shared.tileCoptic, textAlign]}>{coptic}</Text> : null}
      </View>
    );
  };
  const assignedIds = new Set(classroom.items.map((i) => i.hymnId));

  return (
    <ScreenShell lang={lang} title={classroom.name || t.title} subtitle={t.of(classroom.teacher)} onBack={goBackOrHome}>
      <View style={[styles.group, styles.form]}>
        {field(t.classroomName, classroom.name, (name) => updateClassroom(classroom.id, { name }))}
        {field(t.teacherName, classroom.teacher, (teacher) => updateClassroom(classroom.id, { teacher }))}
      </View>

      <Pressable
        onPress={share}
        accessibilityRole="button"
        style={({ pressed }) => [shared.controlButton, shared.playAllButton, pressed && shared.pressed]}>
        <Text style={[shared.controlText, shared.playAllText]}>{t.share}</Text>
      </Pressable>
      <Text style={[styles.hint, textAlign, { marginTop: 8 }]}>{t.shareHint}</Text>

      <SectionHeader title={`${t.assigned} · ${t.hymns(classroom.items.length)}`} />
      {classroom.items.length ? (
        <View style={styles.group}>
          {classroom.items.map((item, i) => {
            const hymn = findHymn(item.hymnId);
            if (!hymn) return null;
            return (
              <View key={item.hymnId} style={[styles.row, rowDirection, i > 0 && styles.divider]}>
                <Pressable
                  onPress={() => router.push({ pathname: '/hymn/[id]', params: { id: hymn.id } })}
                  accessibilityRole="button"
                  style={({ pressed }) => [shared.rowTextWrap, pressed && shared.pressed]}>
                  {hymnName(hymn)}
                </Pressable>
                <Pressable
                  onPress={() => {
                    tapFeedback();
                    unassignHymn(classroom.id, item.hymnId);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${t.remove}: ${hymn.title}`}
                  hitSlop={8}
                  style={({ pressed }) => [shared.chip, shared.chipSmall, pressed && shared.pressed]}>
                  <Text style={shared.chipText}>{t.remove}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={[styles.hint, textAlign]}>{t.noneAssigned}</Text>
      )}

      <View style={[shared.searchField, rowDirection, { marginTop: 8, marginBottom: 10 }]}>
        <Text style={shared.searchIcon}>⌕</Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t.find}
          placeholderTextColor={colors.muted}
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          accessibilityLabel={t.find}
          style={[shared.searchInput, textAlign]}
        />
      </View>
      {query.trim() && results.length ? (
        <View style={styles.group}>
          {results.map(({ hymn, location }, i) => {
            const on = assignedIds.has(hymn.id);
            return (
              <View key={hymn.id} style={[styles.row, rowDirection, i > 0 && styles.divider]}>
                <View style={shared.rowTextWrap}>
                  {hymnName(hymn)}
                  <Text style={[styles.sub, textAlign]} numberOfLines={1}>
                    {withoutNumber(displayTitle(location.group, lang))} · {displayTitle(location.service, lang)}
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    if (on) return unassignHymn(classroom.id, hymn.id);
                    successFeedback();
                    assignHymn(classroom.id, { hymnId: hymn.id, language: assignedLanguage(hymn, lang) });
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  hitSlop={8}
                  style={({ pressed }) => [shared.chip, shared.chipSmall, on && shared.chipActive, pressed && shared.pressed]}>
                  <Text style={[shared.chipText, on && shared.chipTextActive]}>{on ? t.isAssigned : t.assign}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      <Pressable onPress={remove} accessibilityRole="button" style={({ pressed }) => [{ paddingVertical: 18 }, pressed && shared.pressed]}>
        <Text style={[styles.danger, { textAlign: 'center' }]}>{t.delete}</Text>
      </Pressable>
    </ScreenShell>
  );
}
