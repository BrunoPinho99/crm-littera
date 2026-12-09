/**
 * Gerador de conteúdo de e-mail comercial para escolas e cursinhos.
 * Posiciona a Littera como plataforma de correção de redações no modelo ENEM (5 competências do INEP).
 */
export function generateLeadEmailContent(lead: {
  nome_escola: string;
  nome_decisor?: string | null;
  cidade?: string | null;
  uf?: string | null;
  decisor_encaminhamento?: string | null;
  cargo_decisor?: string | null;
  email_institucional?: boolean;
}) {
  const schoolName = lead.nome_escola;
  const recipientName = lead.nome_decisor?.trim() || '';
  const encaminharPara = lead.decisor_encaminhamento?.trim() || '';
  const cargoEncaminhamento = lead.cargo_decisor?.trim() || '';
  const regiaoTexto = lead.cidade
    ? `${lead.cidade}${lead.uf ? `/${lead.uf}` : ''}`
    : 'sua região';

  const subject = `Correção de redações no padrão ENEM · ${schoolName}`;

  const abertura =
    lead.email_institucional && encaminharPara
      ? `Olá, equipe da ${schoolName}. Poderiam encaminhar esta mensagem para ${encaminharPara}${cargoEncaminhamento ? ` (${cargoEncaminhamento})` : ''}?`
      : recipientName
        ? `Olá, ${recipientName},`
        : `Olá, equipe pedagógica da ${schoolName},`;

  const text = `${abertura}

Acompanho o trabalho acadêmico da ${schoolName} em ${regiaoTexto} e gostaria de apresentar a Littera, nossa plataforma de correção de redações no modelo oficial do ENEM (nas 5 competências do INEP).

Escolas e cursinhos parceiros utilizam a plataforma para aliviar a sobrecarga de correções dos professores, reduzir custos operacionais e permitir que os alunos treinem semanalmente com devolutivas rápidas e detalhadas — elevando o desempenho médio em redação.

Você teria 15 minutos nesta semana para conversarmos sobre os simulados e o planejamento de redação da ${schoolName}?

Atenciosamente,
Bruno Pinho — Fundador, Littera (littera.app.br)`;

  const aberturaHtml =
    lead.email_institucional && encaminharPara
      ? `Olá, equipe da <strong>${schoolName}</strong>. Poderiam encaminhar esta mensagem para <strong>${encaminharPara}</strong>${cargoEncaminhamento ? ` (${cargoEncaminhamento})` : ''}?`
      : recipientName
        ? `Olá, <strong>${recipientName}</strong>,`
        : `Olá, equipe pedagógica da <strong>${schoolName}</strong>,`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; line-height: 1.6; max-width: 600px;">
      <p>${aberturaHtml}</p>
      <p>
        Acompanho o trabalho acadêmico da <strong>${schoolName}</strong> em ${regiaoTexto} e gostaria de apresentar a <strong>Littera</strong>, nossa plataforma de correção de redações no modelo oficial do ENEM (nas 5 competências do INEP).
      </p>
      <p>
        Escolas e cursinhos parceiros utilizam a plataforma para aliviar a sobrecarga dos professores, reduzir custos operacionais e elevar o desempenho dos alunos nos simulados e vestibulares.
      </p>
      <p>Você teria <strong>15 minutos</strong> nesta semana para avaliarmos aderência para a ${schoolName}?</p>
      <br />
      <hr style="border: 0; border-top: 1px solid #e2e8f0;" />
      <p style="margin-top: 16px; font-size: 14px; color: #475569;">
        <strong>Bruno Pinho — Fundador, Littera</strong><br />
        <span style="color: #ea580c; font-weight: 600;">Correção de Redações no Padrão ENEM</span>
      </p>
    </div>
  `;

  return { subject, text, html };
}
