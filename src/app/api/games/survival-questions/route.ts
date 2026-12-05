import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { getAuthenticatedUser } from '@/lib/serverUser';

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Silakan masuk kembali.' }, { status: 401 });

  try {
    const admin = getSupabaseAdmin();
    // Fetch a pool of TWK/TIU questions that have a single clear correct_answer (A-E)
    const { data, error } = await admin
      .from('questions')
      .select('id, question_text, option_a, option_b, option_c, option_d, option_e, correct_answer, category')
      .in('category', ['TWK', 'TIU'])
      .not('correct_answer', 'is', null)
      .limit(120);

    if (error) throw error;

    const valid = (data || []).filter(
      (q) =>
        q.question_text &&
        q.option_a &&
        q.option_b &&
        q.option_c &&
        q.option_d &&
        ['A', 'B', 'C', 'D', 'E'].includes(String(q.correct_answer || '').trim().toUpperCase())
    );

    // Fisher-Yates shuffle and pick 10
    for (let i = valid.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [valid[i], valid[j]] = [valid[j], valid[i]];
    }

    const selected = valid.slice(0, 10).map((q) => {
      const choices = [q.option_a, q.option_b, q.option_c, q.option_d];
      if (q.option_e) choices.push(q.option_e);
      const letter = String(q.correct_answer).trim().toUpperCase();
      const answerIndex = ['A', 'B', 'C', 'D', 'E'].indexOf(letter);
      return {
        id: q.id,
        category: q.category,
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
