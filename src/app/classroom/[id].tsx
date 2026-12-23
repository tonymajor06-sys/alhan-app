import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { createAlhanStyles, goBackOrHome, ScreenShell, withCopticFont, withoutNumber } from '@/components/alhan-ui';
import { classroomWords, createClassroomStyles } from '@/components/classroom-ui';
import { successFeedback, tapFeedback } from '@/components/haptics';
import { useHymnSearch } from '@/components/hymn-search';
import { hymnTrack } from '@/components/hymn-tracks';
import { SectionHeader } from '@/components/lists';
import { confirmThen, notify, shareText } from '@/components/share-text';
import { classWebUrl } from '@/constants/site';
import { displayTitle } from '@/data/arabic-titles';
import { titleLines } from '@/data/hymn-titles';
import { Hymn } from '@/data/hymns';
import { useAlhanColors, useThemedStyles } from '@/hooks/use-alhan-colors';
import { classSignature, fetchStudents, getClassCode, needsSync, removeStudent, showCode, StudentListening, syncClassroom } from '@/hooks/class-codes';
import { assignHymn, deleteClassroom, getTeachingClassroom, unassignHymn, updateClassroom, useTeaching } from '@/hooks/use-classrooms';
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
  const [gettingCode, setGettingCode] = useState(false);
  // The classroom as it was when sending it to its code last failed (no internet)
  const [failedAs, setFailedAs] = useState<string | null>(null);

  // A classroom with a code sends each change to it a moment after it is made (and on leaving the page), so the
  // students opening the code see the hymns as they are now
  const dirty = !!classroom && needsSync(classroom);
  const signature = classroom ? classSignature(classroom) : '';
  useEffect(() => {
    if (!dirty || !id) return;
    const timer = setTimeout(() => {
      syncClassroom(id).then((ok) => setFailedAs(ok ? null : signature));
    }, 1200);
    return () => clearTimeout(timer);
  }, [dirty, signature, id]);
  useEffect(
    () => () => {
      const c = id ? getTeachingClassroom(id) : undefined;
      if (c && needsSync(c)) syncClassroom(c.id);
    },
    [id]
  );

  // Its students (with a code): each one's name and how long they listened to the hymns assigned, loaded whenever the
  // page is shown; sorted by who listened most, or by name
  const [students, setStudents] = useState<StudentListening[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  // When the list was loaded, to say how long ago each student listened
  const [loadedAt, setLoadedAt] = useState(0);
  const [sortBy, setSortBy] = useState<'most' | 'name'>('most');
  const [openStudent, setOpenStudent] = useState<string | null>(null);
  const loadStudents = useCallback(async () => {
    const room = id ? getTeachingClassroom(id) : undefined;
    if (!room?.code) return;
    setLoading(true);
    const list = await fetchStudents(room);
    setLoading(false);
    setLoadFailed(!list);
    if (list) {
      setStudents(list);
      setLoadedAt(Date.now());
    }
  }, [id]);
  const hasCode = !!classroom?.code;
  useFocusEffect(
    useCallback(() => {
      if (hasCode) loadStudents();
    }, [hasCode, loadStudents])
  );

  if (!classroom) {
    return (
      <ScreenShell lang={lang} title={t.title} onBack={goBackOrHome}>
        {null}
      </ScreenShell>
    );
  }

  const share = () => {
    tapFeedback();
    shareText(t.invite(classroom.name, classroom.teacher, classWebUrl(classroom)), t.copied);
  };
  const getCode = async () => {
    if (gettingCode) return;
    tapFeedback();
    setGettingCode(true);
    const code = await getClassCode(classroom.id);
    setGettingCode(false);
    if (code) successFeedback();
    else notify(t.noInternet);
  };
  const shareCode = () => {
    if (!classroom.code) return;
    tapFeedback();
    shareText(t.codeInvite(classroom.name, classroom.teacher, showCode(classroom.code), classWebUrl(classroom)), t.copied);
  };
  const remove = () =>
    confirmThen(t.deleteSure, t.delete, t.cancel, () => {
      deleteClassroom(classroom.id);
      goBackOrHome();
    });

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
  // Each student's time on the hymns assigned now, when they last listened and how many they played
  const studentRows = (list: StudentListening[]) =>
    list
      .map((st) => {
        const heard = classroom.items.map((i) => st.hymns[i.hymnId]).filter(Boolean);
        return {
          ...st,
          total: heard.reduce((n, h) => n + h.s, 0),
          last: heard.reduce((n, h) => Math.max(n, h.l), 0),
          played: heard.filter((h) => h.p > 0).length,
        };
      })
      .sort((a, b) =>
        sortBy === 'most' && b.total !== a.total ? b.total - a.total : (a.name || '~').localeCompare(b.name || '~', lang === 'ar' ? 'ar' : 'en')
      );

  return (
    <ScreenShell lang={lang} title={classroom.name || t.title} subtitle={t.of(classroom.teacher)} onBack={goBackOrHome}>
      <View style={[styles.group, styles.form]}>
        {field(t.classroomName, classroom.name, (name) => updateClassroom(classroom.id, { name }))}
        {field(t.teacherName, classroom.teacher, (teacher) => updateClassroom(classroom.id, { teacher }))}
      </View>

      <Pressable
        onPress={share}
        accessibilityRole="button"
        style={({ pressed }) => [shared.controlButton, styles.button, shared.playAllButton, pressed && shared.pressed]}>
        <Text style={[shared.controlText, shared.playAllText]}>{t.share}</Text>
      </Pressable>
      <Text style={[styles.hint, textAlign, { marginTop: 8 }]}>{t.shareHint}</Text>

      <SectionHeader title={t.codeTitle} />
      <View style={[styles.group, styles.form]}>
        {classroom.code ? (
          <>
            <Text selectable style={styles.code} accessibilityLabel={`${t.codeTitle}: ${classroom.code.split('').join(' ')}`}>
              {showCode(classroom.code)}
            </Text>
            {dirty && failedAs === signature ? (
              <Pressable
                onPress={() => {
                  setFailedAs(null);
                  syncClassroom(classroom.id).then((ok) => setFailedAs(ok ? null : signature));
                }}
                accessibilityRole="button"
                style={({ pressed }) => pressed && shared.pressed}>
                <Text style={[styles.sub, { textAlign: 'center', marginTop: 0 }]}>{`${t.syncFailed} ${t.tryAgain}`}</Text>
              </Pressable>
            ) : (
              <Text style={[styles.sub, { textAlign: 'center', marginTop: 0 }]}>{dirty ? t.syncing : t.synced}</Text>
            )}
            <Pressable
              onPress={shareCode}
              accessibilityRole="button"
              style={({ pressed }) => [shared.controlButton, styles.button, pressed && shared.pressed]}>
              <Text style={shared.controlText}>{t.shareCode}</Text>
            </Pressable>
          </>
        ) : (
          <Pressable
            onPress={getCode}
            disabled={gettingCode}
            accessibilityRole="button"
            style={({ pressed }) => [shared.controlButton, styles.button, pressed && shared.pressed]}>
            {gettingCode ? <ActivityIndicator color={colors.gold} /> : <Text style={shared.controlText}>{t.getCode}</Text>}
          </Pressable>
        )}
        <Text style={[styles.hint, textAlign, { marginBottom: 0 }]}>{gettingCode ? t.gettingCode : t.codeHint}</Text>
      </View>

      <SectionHeader title={students && classroom.code ? `${t.students} · ${students.length}` : t.students} />
      {!classroom.code ? (
        <Text style={[styles.hint, textAlign]}>{t.needCodeForStudents}</Text>
      ) : (
        <>
          <View style={[rowDirection, { gap: 8, marginBottom: 10, alignItems: 'center' }]}>
            {(['most', 'name'] as const).map((key) => (
              <Pressable
                key={key}
                onPress={() => setSortBy(key)}
                accessibilityRole="button"
                accessibilityState={{ selected: sortBy === key }}
                style={({ pressed }) => [shared.chip, shared.chipSmall, sortBy === key && shared.chipActive, pressed && shared.pressed]}>
                <Text style={[shared.chipText, sortBy === key && shared.chipTextActive]}>{key === 'most' ? t.sortMost : t.sortName}</Text>
              </Pressable>
            ))}
            <View style={{ flex: 1 }} />
            <Pressable
              onPress={loadStudents}
              disabled={loading}
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [shared.chip, shared.chipSmall, pressed && shared.pressed]}>
              {loading ? <ActivityIndicator color={colors.gold} /> : <Text style={shared.chipText}>{t.refresh}</Text>}
            </Pressable>
          </View>
          {loadFailed && !students ? <Text style={[styles.hint, textAlign]}>{t.couldNotLoad}</Text> : null}
          {students && !students.length ? <Text style={[styles.hint, textAlign]}>{t.noStudents}</Text> : null}
          {students && students.length ? (
            <View style={styles.group}>
              {studentRows(students).map((st, i) => {
                const isOpen = openStudent === st.id;
                const name = st.name || t.noName;
                return (
                  <View key={st.id} style={i > 0 && styles.divider}>
                    <Pressable
                      onPress={() => setOpenStudent(isOpen ? null : st.id)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: isOpen }}
                      accessibilityLabel={`${name}, ${t.listened(st.total)}`}
                      style={({ pressed }) => [styles.row, rowDirection, pressed && styles.pressed]}>
                      <Text style={[styles.sub, { width: 26, marginTop: 0 }]}>{`${i + 1}.`}</Text>
                      <View style={shared.rowTextWrap}>
                        <Text style={[styles.name, textAlign]} numberOfLines={1}>
                          {name}
                        </Text>
                        <Text style={[styles.sub, textAlign]} numberOfLines={1}>
                          {st.last ? t.lastHeard(t.ago(loadedAt - st.last)) : t.neverHeard} · {t.hymnsPlayed(st.played, classroom.items.length)}
                        </Text>
                      </View>
                      <Text style={styles.studentTime}>{t.listened(st.total)}</Text>
                    </Pressable>
                    {isOpen ? (
                      <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 6 }}>
                        {classroom.items.map((item) => {
                          const hymn = findHymn(item.hymnId);
                          const heard = st.hymns[item.hymnId];
                          if (!hymn) return null;
                          return (
                            <View key={item.hymnId} style={[rowDirection, { gap: 10, alignItems: 'center' }]}>
                              <Text style={[styles.sub, textAlign, { flex: 1, marginTop: 0 }]} numberOfLines={1}>
                                {withCopticFont(titleLines(hymn, lang, settings.titleStyle).main)}
                              </Text>
                              <Text style={[styles.sub, { marginTop: 0 }]}>
                                {heard?.p ? `${t.listened(heard.s)} · ${t.timesPlayed(heard.p)}` : t.notYet}
                                {heard?.k ? ` · ${t.learntMark}` : ''}
                              </Text>
                            </View>
                          );
                        })}
                        <Pressable
                          onPress={() =>
                            confirmThen(t.removeStudentSure(name), t.removeStudent, t.cancel, async () => {
                              if (await removeStudent(classroom, st.id)) setStudents((list) => list?.filter((x) => x.id !== st.id) ?? null);
                              else notify(t.noInternet);
                            })
                          }
                          accessibilityRole="button"
                          style={({ pressed }) => [{ paddingTop: 6 }, pressed && shared.pressed]}>
                          <Text style={[styles.danger, textAlign, { fontSize: 13 }]}>{t.removeStudent}</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}
        </>
      )}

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
