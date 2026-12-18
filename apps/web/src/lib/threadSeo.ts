/**
 * Search metadata for a public thread page: the JSON-LD and the meta description.
 *
 * A forum post is one question with community answers, which is what Google's QAPage is
 * for; a conversation captured from a tracked text channel has no single question, so it
 * is a DiscussionForumPosting. People appear under the same aliases as on the page
 * ("Original poster", "Helper 1"), never their Discord names or ids, and every text runs
 * through the page's `clean` (mentions → aliases). The AI summary is not an answer anyone
 * gave, so it is never marked up as one.
 */

export interface SeoMessage {
  id?: string;
  authorId: string;
  content: string;
  createdAt: string;
  reactions?: number;
}

export interface SeoThread {
  kind: 'forum' | 'channel';
  title: string;
  questionBody: string;
  opUserId: string | null;
  acceptedAnswerText: string | null;
  acceptedAnswerMessageId: string | null;
  acceptedAnswerAuthorId: string | null;
  createdAt: Date | string | null;
  solvedAt: Date | string | null;
  transcript: SeoMessage[] | null;
}

export interface ThreadSeoInput {
  thread: SeoThread;
  pageUrl: string;
  homeUrl: string;
  /** Help-center name for the breadcrumb, e.g. "Acme Help Center". */
  homeName: string;
  channel?: { name: string; url: string } | null;
  aliasOf: (authorId: string) => string;
  clean: (text: string) => string;
}

/** Suggested answers beyond the accepted one, newest-first order kept as in the thread. */
const MAX_SUGGESTED = 5;
const MAX_COMMENTS = 10;

function iso(d: Date | string | null | undefined): string | undefined {
  if (!d) return undefined;
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? undefined : t.toISOString();
}

export function threadStructuredData(input: ThreadSeoInput): Record<string, unknown> {
  const { thread, pageUrl, aliasOf, clean } = input;
  const transcript = thread.transcript ?? [];
  const person = (id: string | null | undefined) => ({
    '@type': 'Person',
    name: id ? aliasOf(id) : 'Member',
  });
  const dated = (d: Date | string | null | undefined) => {
    const v = iso(d);
    return v ? { datePublished: v } : {};
  };
  const askedAt = transcript[0]?.createdAt ?? thread.createdAt;
  const acceptedMsg = thread.acceptedAnswerMessageId
    ? transcript.find((m) => m.id === thread.acceptedAnswerMessageId)
    : undefined;
  const anchor = (m: SeoMessage) => (m.id ? `${pageUrl}#m-${m.id}` : pageUrl);

  let main: Record<string, unknown>;
  if (thread.kind === 'channel') {
    main = {
      '@type': 'DiscussionForumPosting',
      headline: thread.title,
      text: clean(thread.questionBody || thread.title),
      url: pageUrl,
      author: person(transcript[0]?.authorId ?? thread.opUserId),
      ...dated(askedAt),
      comment: transcript
        .slice(1)
        .filter((m) => m.content.trim())
        .slice(0, MAX_COMMENTS)
        .map((m) => ({
          '@type': 'Comment',
          text: clean(m.content),
          author: person(m.authorId),
          ...dated(m.createdAt),
        })),
    };
  } else {
    const accepted = thread.acceptedAnswerText?.trim() ? thread.acceptedAnswerText : null;
    // Other people's replies (not the asker's follow-ups), minus the accepted one.
    const suggested = transcript
      .filter((m, i) => i > 0 && m.content.trim() && m.authorId !== thread.opUserId && m !== acceptedMsg)
      .slice(0, MAX_SUGGESTED);
    const answer = (text: string, m: SeoMessage | undefined, url: string, authorId?: string | null) => ({
      '@type': 'Answer',
      text: clean(text),
      url,
      author: person(m?.authorId ?? authorId),
      ...dated(m?.createdAt ?? thread.solvedAt),
      upvoteCount: m?.reactions ?? 0,
    });
    main = {
      '@type': 'QAPage',
      mainEntity: {
        '@type': 'Question',
        name: thread.title,
        text: clean(thread.questionBody || thread.title),
        url: pageUrl,
        author: person(thread.opUserId),
        ...dated(askedAt),
        answerCount: (accepted ? 1 : 0) + suggested.length,
        ...(accepted
          ? {
              acceptedAnswer: answer(
                accepted,
                acceptedMsg,
                `${pageUrl}#answer`,
                thread.acceptedAnswerAuthorId,
              ),
            }
          : {}),
        ...(suggested.length > 0
          ? { suggestedAnswer: suggested.map((m) => answer(m.content, m, anchor(m))) }
          : {}),
      },
    };
  }

  const crumbs = [
    { name: input.homeName, item: input.homeUrl },
    ...(input.channel ? [{ name: input.channel.name, item: input.channel.url }] : []),
    { name: thread.title, item: pageUrl },
  ];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      main,
      {
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, ...c })),
      },
    ],
  };
}

function clip(s: string, n: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const cut = t.lastIndexOf(' ', n - 1);
  return `${t.slice(0, cut > n * 0.6 ? cut : n - 1)}…`;
}

/**
 * The search snippet: the question, and when it is short, the start of the answer too,
 * so a result says both what was asked and that it was answered. Cut at a word boundary.
 */
export function threadMetaDescription(question: string, answer: string, max = 160): string {
  const q = question.replace(/\s+/g, ' ').trim();
  const a = answer.replace(/\s+/g, ' ').trim();
  if (q.length >= 100 || !a) return clip(q, max);
  const lead = `${q.replace(/[.?!:]*$/, '')}${q.endsWith('?') ? '?' : '.'}`;
  return clip(`${lead} Answer: ${a}`, max);
}
