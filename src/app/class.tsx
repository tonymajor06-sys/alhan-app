import { router, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, Text, TextInput, View } from 'react-native';

import { createAlhanStyles, goBackOrHome, hymnHref, ScreenShell, withCopticFont } from '@/components/alhan-ui';
import { classroomWords, createClassroomStyles } from '@/components/classroom-ui';
import { successFeedback, tapFeedback } from '@/components/haptics';
import { SectionHeader } from '@/components/lists';
import { progressReport } from '@/components/progress-report';
import { notify, shareText } from '@/components/share-text';
import { classAppUrl, parseListItems } from '@/constants/site';
import { titleLines } from '@/data/hymn-titles';
import { locateHymn } from '@/data/search';
import { cleanCode, fetchClassroom, FetchedClass, isCode, leaveOnServer, sendMyListening } from '@/hooks/class-codes';
import { useAlhanColors, useThemedStyles } from '@/hooks/use-alhan-colors';
import { Classroom, getJoined, joinClassroom, leaveClassroom, useJoined } from '@/hooks/use-classrooms';
import { useLearning, usePracticeDays } from '@/hooks/use-learning';
import { getListeningLog, useListeningLog } from '@/hooks/use-listening';
import { updateSettings, useSettings } from '@/hooks/use-settings';

// A classroom's link (/class?c=...&n=...&t=...&h=...&k=..., see classPath): its name, teacher and hymns to learn, Join (the
// hymns go on Hymns to learn; opened again, the new ones are added), how each hymn is going, and Send my progress.
// Opens on the website too, with a button to open it in the app.
export default function ClassLinkScreen() {
  const { c, n, t: teacherParam, h, k } = useLocalSearchParams<{ c?: string; n?: string; t?: string; h?: string; k?: string }>();
  const settings = useSettings();
  const lang = settings.language;
  const t = classroomWords[lang];
  const rtl = lang === 'ar';
  const shared = useThemedStyles(createAlhanStyles);
  const styles = useThemedStyles(createClassroomStyles);
  const colors = useAlhanColors();
  const rowDirection = rtl ? shared.rowReverse : shared.row;
  const textAlign = rtl ? shared.alignRight : shared.alignLeft;
  const learnList = useLearning();
  const log = useListeningLog();
  const days = usePracticeDays();
  const joinedAll = useJoined();
  const [message, setMessage] = useState<string | null>(null);

  // With a class code, the classroom as the teacher has it now (hymns assigned since the link was sent); the link's
  // own copy is shown meanwhile, and stays when there is no internet
  const code = isCode(cleanCode(k ?? '')) ? cleanCode(k ?? '') : undefined;
  const [answer, setAnswer] = useState<{ code: string; found: FetchedClass | null } | null>(null);
  const fetched = answer && answer.code === code ? answer.found : null;
  const fetching = !!code && answer?.code !== code;
  useEffect(() => {
    if (!code) return;
    let live = true;
    fetchClassroom(code).then((found) => {
      if (live) setAnswer({ code, found: found && found !== 'missing' ? found : null });
    });
    return () => {
      live = false;
    };
  }, [code]);

  // Hymns no longer in the app (or a link cut short) are left out
  const classroom: Classroom = {
    id: (fetched?.id ?? c ?? '').trim(),
    name: (fetched?.name ?? n ?? '').trim() || t.classOf,
    teacher: (fetched?.teacher ?? teacherParam ?? '').trim(),
    code,
    items: (fetched?.items ?? parseListItems(h)).flatMap(({ slug, language }) => {
      const hymn = locateHymn(slug)?.hymn;
      return hymn ? [{ hymnId: hymn.id, language }] : [];
    }),
  };
  const joined = joinedAll.find((x) => x.id === classroom.id);
  const newCount = joined ? classroom.items.filter((i) => !joined.items.some((j) => j.hymnId === i.hymnId)).length : 0;
  // A classroom can be joined before its hymns are assigned (they come through its code, or a link sent again)
  const readable = !!classroom.id;

  const join = () => {
    // With a code, the teacher sees each student by name
    if (code && !joined && !settings.studentName.trim()) return notify(t.needYourName);
    successFeedback();
    setMessage(t.joinedAdded(joinClassroom(classroom)));
    const room = getJoined().find((x) => x.id === classroom.id);
    if (room) sendMyListening(room);
  };
  const send = () => {
    if (!settings.studentName.trim()) return notify(t.needYourName);
    tapFeedback();
    const report = progressReport(settings.studentName, learnList, getListeningLog(), days, lang, new Date(), {
      name: classroom.name,
      teacher: classroom.teacher,
      hymnIds: classroom.items.map((i) => i.hymnId),
    });
    shareText(report, t.reportCopied);
  };

  return (
    <ScreenShell lang={lang} title={classroom.name} subtitle={classroom.teacher ? t.of(classroom.teacher) : null} onBack={goBackOrHome}>
      <Head>
        <title>{`${classroom.name} | Coptic Psalmody`}</title>
        <meta property="og:title" content={classroom.name} />
        <meta property="og:description" content="A classroom of hymns to learn on Coptic Psalmody." />
      </Head>
      {!readable && fetching ? (
        <View style={{ paddingVertical: 24, alignItems: 'center', gap: 10 }}>
          <ActivityIndicator color={colors.gold} />
          <Text style={[styles.hint, { textAlign: 'center' }]}>{t.loading}</Text>
        </View>
      ) : !readable ? (
        <Text style={[shared.emptyText, textAlign]}>{t.unreadable}</Text>
      ) : (
        <>
          {Platform.OS === 'web' ? (
            <View style={[styles.group, styles.form]}>
              <Text style={[styles.hint, textAlign, { marginBottom: 0 }]}>{t.openAppHint}</Text>
              <Pressable
                onPress={() => Linking.openURL(classAppUrl(classroom))}
                accessibilityRole="link"
                style={({ pressed }) => [shared.controlButton, styles.button, pressed && shared.pressed]}>
                <Text style={shared.controlText}>{t.openApp}</Text>
              </Pressable>
            </View>
          ) : null}

          {!joined && code ? (
            <View style={[styles.group, styles.form]}>
              <View style={[shared.searchField, rowDirection]}>
                <TextInput
                  value={settings.studentName}
                  onChangeText={(studentName) => updateSettings({ studentName })}
                  placeholder={t.yourName}
                  placeholderTextColor={colors.muted}
                  autoCorrect={false}
                  textContentType="name"
                  accessibilityLabel={t.yourName}
                  style={[shared.searchInput, textAlign]}
                />
              </View>
              <Text style={[styles.hint, textAlign, { marginBottom: 0 }]}>{t.sharedWithTeacher}</Text>
            </View>
          ) : null}
          {!joined || newCount ? (
            <Pressable
              onPress={join}
              accessibilityRole="button"
              style={({ pressed }) => [shared.controlButton, styles.button, shared.playAllButton, pressed && shared.pressed]}>
              <Text style={[shared.controlText, shared.playAllText]}>{joined ? t.newHymns(newCount) : t.join}</Text>
            </Pressable>
          ) : (
            <Text style={[styles.name, textAlign, { color: colors.gold }]}>{t.isJoined}</Text>
          )}
          {message ? <Text style={[styles.hint, textAlign, { marginTop: 8 }]}>{message}</Text> : null}

          {joined ? (
            <View style={[styles.group, styles.form, { marginTop: 12 }]}>
              <View style={[shared.searchField, rowDirection]}>
                <TextInput
                  value={settings.studentName}
                  onChangeText={(studentName) => updateSettings({ studentName })}
                  placeholder={t.yourName}
                  placeholderTextColor={colors.muted}
                  autoCorrect={false}
                  textContentType="name"
                  accessibilityLabel={t.yourName}
                  style={[shared.searchInput, textAlign]}
                />
              </View>
              <Pressable
                onPress={send}
                accessibilityRole="button"
                style={({ pressed }) => [shared.controlButton, styles.button, shared.playAllButton, pressed && shared.pressed]}>
                <Text style={[shared.controlText, shared.playAllText]}>{t.send(classroom.teacher)}</Text>
              </Pressable>
            </View>
          ) : null}

          <SectionHeader title={`${t.assigned} · ${t.hymns(classroom.items.length)}`} />
          {!classroom.items.length ? <Text style={[styles.hint, textAlign]}>{fetching ? t.loading : t.noHymnsYet}</Text> : null}
          <View style={[styles.group, !classroom.items.length && { display: 'none' }]}>
            {classroom.items.map((item, i) => {
              const hymn = locateHymn(item.hymnId)!.hymn;
              const { main, coptic } = titleLines(hymn, lang, settings.titleStyle);
              const heard = log[item.hymnId];
              const status =
                learnList[item.hymnId]?.status === 'known'
                  ? t.learnt
                  : heard?.plays
                    ? `${t.played} ${heard.plays}×`
                    : t.notYet;
              return (
                <Pressable
                  key={item.hymnId}
                  onPress={() => router.push({ ...hymnHref(item.hymnId, item.language), params: { ...hymnHref(item.hymnId, item.language).params, learn: '1' } })}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.row, rowDirection, i > 0 && styles.divider, pressed && styles.pressed]}>
                  <View style={shared.rowTextWrap}>
                    <Text style={[styles.name, textAlign]}>
                      {`${i + 1}. `}
                      {withCopticFont(main)}
                    </Text>
                    {coptic ? <Text style={[shared.tileCoptic, textAlign]}>{coptic}</Text> : null}
                    {joined ? <Text style={[styles.sub, textAlign]}>{status}</Text> : null}
                  </View>
                  <Text style={styles.sub}>{rtl ? '‹' : '›'}</Text>
                </Pressable>
              );
            })}
          </View>

          {joined ? (
            <Pressable
              onPress={() => {
                if (joined) leaveOnServer(joined);
                leaveClassroom(classroom.id);
                setMessage(null);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [{ paddingVertical: 18 }, pressed && shared.pressed]}>
              <Text style={[styles.danger, { textAlign: 'center' }]}>{t.leave}</Text>
            </Pressable>
          ) : null}
        </>
      )}
    </ScreenShell>
  );
}
