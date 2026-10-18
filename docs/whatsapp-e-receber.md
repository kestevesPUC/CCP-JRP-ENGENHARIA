# Contas a receber e WhatsApp

## Contas a receber

Espelha o contas a pagar, sem natureza nem rateio.

- **Clientes** (`/api/clientes`): mesmo layout dos fornecedores (CNPJ com busca na Receita, telefone, aniversário). Cliente com títulos não pode ser excluído.
- **Títulos a receber** (`/api/receber`): documento, histórico, vencimento, emissão, valor e forma de recebimento.
  - **Receber** (`POST /api/receber/:id/recebimento`): regra `recebido − juros + desconto = valor`.
  - **Estornar** recebimento e excluir título já recebido: só nível A. Nível C (Consulta) apenas visualiza.
  - Tudo é auditado (entidades `receber` e `cliente`) e exportável em CSV (`/api/exportar/receber`, `/api/exportar/clientes`).
- Tabelas `clientes` e `receber` (migração 5). Valores em centavos.

> O menu "Movimento" passou a se chamar **Contas a pagar**.

## WhatsApp

Usa a biblioteca **whatsapp-web.js** (não oficial) com o **Microsoft Edge ou Google Chrome já instalado** no computador
(o Chromium não é embutido, para manter o instalador leve). Camadas:

| Arquivo | Papel |
|---|---|
| `src/infrastructure/whatsapp/WhatsAppWebGateway.js` | Conexão real: QR Code, sessão salva em `AppData\ccp-node\whatsapp`, envio, desvinculação |
| `src/infrastructure/whatsapp/NullWhatsAppGateway.js` | Usado fora do Electron e nos testes (nada é enviado) |
| `src/application/WhatsAppService.js` | Valida telefone (BR), limita ritmo, audita |
| `src/presentation/http/controllers/WhatsAppController.js` | Rotas `/api/whatsapp/*` |
| `public/js/views/administracao.js` | Tela **Administração** (nível A): vincular por QR Code, desvincular |
| `public/js/components/whatsappDialog.js` | Modal de envio (telefone e mensagem editáveis) |
| `public/js/whatsappMessages.js` | Modelos: aviso ao fornecedor e cobrança ao cliente |

### Como vincular
1. Entre como administrador e abra **Administração**.
2. Clique em **Vincular WhatsApp** e leia o QR Code: celular → *Aparelhos conectados → Conectar um aparelho*.
3. A sessão fica salva; ao reabrir o programa ele reconecta sozinho. **Desvincular** apaga a sessão.

### Onde enviar
- **Contas a pagar → ⋯ → Notificar fornecedor** (usa o telefone do fornecedor).
- **Contas a receber → ⋯ → Cobrar devedor** (usa o telefone do cliente).

O texto vem pronto, mas a pessoa confere e confirma — nada é enviado automaticamente.

### Salvaguardas
- Uma mensagem por vez, com intervalo mínimo de 5 s e no máximo 40 por hora.
- O número é validado (DDD + número) e checado no WhatsApp antes do envio.
- A auditoria registra quem enviou, para qual número (mascarado: `55 31 *****-8888`) e o contexto, **sem guardar o texto**.
- Nível C não envia; o QR Code só é entregue ao nível A.

### Riscos
A biblioteca automatiza o WhatsApp Web e **não é oficial**: o WhatsApp pode bloquear o número. Use um número exclusivo da
empresa e apenas para mensagens esperadas pelo destinatário. Uma alternativa sem esse risco é a API oficial
(WhatsApp Business Cloud), que exige conta Meta Business e modelos aprovados.
