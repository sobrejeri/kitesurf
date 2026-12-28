import { StudentEmpty, StudentPageTitle } from '@/components/student/page-title';
import { ButtonLink } from '@/components/ui';

/** Link antigo ou de outra conta: mantém o menu do app e oferece um caminho de volta. */
export default function StudentNotFound() {
  return (
    <>
      <StudentPageTitle title="Página não encontrada" />
      <StudentEmpty title="Este endereço não está disponível" action={<ButtonLink href="/aluno/aulas" className="px-7">Ver minhas aulas</ButtonLink>}>
        O link pode ter mudado ou pertencer a outra conta.
      </StudentEmpty>
    </>
  );
}
