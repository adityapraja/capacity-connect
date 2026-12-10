import { redirect } from 'next/navigation';

export default function NewQuestionnaireRedirectPage() {
  redirect('/trainer/questionnaires/create');
}
