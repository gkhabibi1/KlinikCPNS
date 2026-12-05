import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { getAuthenticatedUser } from '@/lib/serverUser';

type QuestionRow = {
  id: string;
  question_text: string;
  option_a: string | null;
  option_b: string | null;
  option_c: string | null;
  option_d: string | null;
  option_e: string | null;
  correct_answer: string | null;
  question_category: string | null;
  category: string | null;
};

const categories = ['TWK', 'TIU', 'TKP'] as const;

function resolveCategory(questionCategory: string | null, category: string | null) {
  const values = [questionCategory, category].map((value) => (value || '').trim().toUpperCase());
  // Older rows can have the default TWK in one column and the actual category in the other.
  const matches = categories.filter((item) => values.some((value) => value === item || value.startsWith(`${item} `)));
  return matches.find((item) => item !== 'TWK') || matches[0] || null;
}

function shuffle<T>(items: T[]) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
  return items;
}

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Silakan masuk kembali.' }, { status: 401 });

  try {
    const admin = getSupabaseAdmin();
    // question_category is the field written by the admin form. category may still
    // contain the legacy default TWK, so read both fields for each SKD category.
    const results = await Promise.all(categories.map((category) =>
      admin
        .from('questions')
        .select('id, question_text, option_a, option_b, option_c, option_d, option_e, correct_answer, question_category, category')
        .or(`question_category.ilike.%${category}%,category.ilike.%${category}%`)
        .not('correct_answer', 'is', null)
        .limit(200)
    ));
    const failed = results.find((result) => result.error);
    if (failed?.error) throw failed.error;

    const rowsByCategory = new Map<string, QuestionRow[]>(categories.map((category) => [category, []]));
    const seen = new Set<string>();
    for (const { data } of results) {
      for (const row of (data || []) as QuestionRow[]) {
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        const category = resolveCategory(row.question_category, row.category);
        if (!category || !row.question_text || !row.option_a || !row.option_b || !row.option_c || !row.option_d) continue;
        if (!['A', 'B', 'C', 'D', 'E'].includes(String(row.correct_answer || '').trim().toUpperCase())) continue;
        rowsByCategory.get(category)?.push(row);
      }
    }

    for (const category of categories) shuffle(rowsByCategory.get(category) || []);

    // Round-robin keeps TWK, TIU, and TKP represented when all exist in the bank.
    const selectedRows: QuestionRow[] = [];
    while (selectedRows.length < 10) {
      let added = false;
      for (const category of categories) {
        const next = rowsByCategory.get(category)?.shift();
        if (next) {
          selectedRows.push(next);
          added = true;
          if (selectedRows.length === 10) break;
        }
      }
      if (!added) break;
    }

    const selected = selectedRows.map((q) => {
      const choices = [q.option_a, q.option_b, q.option_c, q.option_d];
      if (q.option_e) choices.push(q.option_e);
      const letter = String(q.correct_answer).trim().toUpperCase();
      const answerIndex = ['A', 'B', 'C', 'D', 'E'].indexOf(letter);
      return {
        id: q.id,
        category: resolveCategory(q.question_category, q.category),
        question: q.question_text,
        choices,
        answer: answerIndex >= 0 && answerIndex < choices.length ? answerIndex : 0
      };
    });

    return NextResponse.json({ questions: selected });
  } catch (error) {
    console.error('Failed to fetch survival quiz questions:', error);
    return NextResponse.json({ error: 'Gagal memuat soal Survival Quiz.' }, { status: 500 });
  }
}
