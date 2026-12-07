import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  formatWhatsAppNumber,
  validarNumeroWhatsApp,
  enviarMensagemWhatsApp,
} from '@/lib/whatsapp';

describe('WhatsApp (src/lib/whatsapp.ts)', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('formatWhatsAppNumber', () => {
    it('deve formatar número com máscara para 55 + DDD + número', () => {
      expect(formatWhatsAppNumber('(61) 99814-2210')).toBe('5561998142210');
      expect(formatWhatsAppNumber('(11) 3333-4444')).toBe('551133334444');
    });

    it('deve manter número que já começa com DDI 55', () => {
      expect(formatWhatsAppNumber('+55 61 99814-2210')).toBe('5561998142210');
    });

    it('deve assumir DDD 61 para números locais de 8 ou 9 dígitos', () => {
      expect(formatWhatsAppNumber('99814-2210')).toBe('5561998142210');
    });
  });

  describe('validarNumeroWhatsApp', () => {
    it('deve aceitar números brasileiros válidos (12 ou 13 dígitos)', () => {
      const resCelular = validarNumeroWhatsApp('(61) 99814-2210');
      expect(resCelular.valido).toBe(true);
      expect(resCelular.numeroFormatado).toBe('5561998142210');

      const resFixo = validarNumeroWhatsApp('(61) 3351-0606');
      expect(resFixo.valido).toBe(true);
      expect(resFixo.numeroFormatado).toBe('556133510606');
    });

    it('deve rejeitar números vazios, curtos, DDD inválido ou dígitos repetidos', () => {
      expect(validarNumeroWhatsApp('').valido).toBe(false);
      expect(validarNumeroWhatsApp('12345').valido).toBe(false);
      expect(validarNumeroWhatsApp('(00) 99814-2210').valido).toBe(false);
      expect(validarNumeroWhatsApp('(61) 99999-9999').valido).toBe(false);
    });
  });

  describe('enviarMensagemWhatsApp (Evolution API)', () => {
    it('deve retornar erro estruturado sem chamar fetch quando o número for inválido', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      const res = await enviarMensagemWhatsApp({
        telefone: '123',
        texto: 'Olá, diretoria!',
      });

      expect(res.sucesso).toBe(false);
      expect(res.erro).toBeTruthy();
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('deve retornar erro estruturado quando faltarem variáveis de ambiente da Evolution API', async () => {
      delete process.env.EVOLUTION_API_URL;
      delete process.env.EVOLUTION_API_KEY;
      delete process.env.EVOLUTION_INSTANCE_NAME;

      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      const res = await enviarMensagemWhatsApp({
        telefone: '(61) 99814-2210',
        texto: 'Olá, Profa. Helena!',
      });

      expect(res.sucesso).toBe(false);
      expect(res.erro).toContain('Evolution API não configurada');
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('deve enviar POST autenticado para /message/sendText/{instance} e retornar messageId', async () => {
      process.env.EVOLUTION_API_URL = 'https://evo.littera.test/';
      process.env.EVOLUTION_API_KEY = 'secret-evo-key';
      process.env.EVOLUTION_INSTANCE_NAME = 'littera-sdr';

      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            key: { id: 'BAE594145F4C59B4' },
            status: 'PENDING',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const res = await enviarMensagemWhatsApp({
        telefone: '(61) 99814-2210',
        texto: 'Olá Profa. Helena, tudo bem?',
      });

      expect(res.sucesso).toBe(true);
      expect(res.messageId).toBe('BAE594145F4C59B4');
      expect(res.numeroFormatado).toBe('5561998142210');

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith(
        'https://evo.littera.test/message/sendText/littera-sdr',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: 'secret-evo-key',
          },
          body: JSON.stringify({
            number: '5561998142210',
            text: 'Olá Profa. Helena, tudo bem?',
          }),
        })
      );
    });

    it('deve retornar erro estruturado quando a Evolution API responder com erro HTTP', async () => {
      process.env.EVOLUTION_API_URL = 'https://evo.littera.test';
      process.env.EVOLUTION_API_KEY = 'secret-evo-key';
      process.env.EVOLUTION_INSTANCE_NAME = 'littera-sdr';

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Instance disconnected' }), {
          status: 503,
        })
      );

      const res = await enviarMensagemWhatsApp({
        telefone: '(61) 99814-2210',
        texto: 'Teste de envio',
      });

      expect(res.sucesso).toBe(false);
      expect(res.statusHttp).toBe(503);
      expect(res.erro).toContain('Instance disconnected');
    });
  });
});
