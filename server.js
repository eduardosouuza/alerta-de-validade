const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs-extra');
const path = require('path');
const moment = require('moment');
const https = require('https');

const app = express();
const PORT = process.env.PORT || 3000;

// Configurações para produção
if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
}

// Configurações de CORS para produção
const corsOptions = {
    origin: process.env.NODE_ENV === 'production' 
        ? [process.env.FRONTEND_URL, /\.herokuapp\.com$/, /\.railway\.app$/, /\.render\.com$/, /\.vercel\.app$/]
        : '*',
    credentials: true
};
const DADOS_FILE = path.join(__dirname, 'dados', 'produtos.json');
const HISTORICO_FILE = path.join(__dirname, 'dados', 'historico-notificacoes.json');
const CONFIG_FILE = path.join(__dirname, 'dados', 'config-sistema.json');

// Configurações do sistema avançado
let sistemaAtivo = false;
let intervaloPrincipal = null;

// Níveis de alerta configuráveis
const NIVEIS_ALERTA_DEFAULT = [
    { dias: 60, nome: '2 MESES', emoji: '📅', cor: 'info', ativo: true },
    { dias: 30, nome: '30 DIAS', emoji: '⚠️', cor: 'warning', ativo: true },
    { dias: 15, nome: '15 DIAS', emoji: '🟡', cor: 'attention', ativo: true },
    { dias: 10, nome: '10 DIAS', emoji: '🟠', cor: 'caution', ativo: true },
    { dias: 5, nome: '5 DIAS', emoji: '🔴', cor: 'urgent', ativo: true },
    { dias: 1, nome: '1 DIA', emoji: '🚨', cor: 'critical', ativo: true },
    { dias: 0, nome: 'HOJE', emoji: '💀', cor: 'expired', ativo: true }
];

// Middleware
app.use(cors(corsOptions));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));

// Headers de segurança para produção
if (process.env.NODE_ENV === 'production') {
    app.use((req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('X-XSS-Protection', '1; mode=block');
        next();
    });
}

// Garantir que a pasta dados existe
async function inicializarDados() {
    await fs.ensureDir(path.dirname(DADOS_FILE));
    
    if (!await fs.pathExists(DADOS_FILE)) {
        await fs.writeJson(DADOS_FILE, []);
    }
    
    if (!await fs.pathExists(HISTORICO_FILE)) {
        await fs.writeJson(HISTORICO_FILE, {});
    }
    
    if (!await fs.pathExists(CONFIG_FILE)) {
        const configDefault = {
            whatsapp: {
                telefone: process.env.WHATSAPP_PHONE || '555184512105',
                apiKey: process.env.WHATSAPP_API_KEY || '4852876',
                ativo: true
            },
            telegram: {
                botToken: process.env.TELEGRAM_BOT_TOKEN || '',
                chatId: process.env.TELEGRAM_CHAT_ID || '',
                ativo: !!process.env.TELEGRAM_BOT_TOKEN
            },
            sistema: {
                intervaloMinutos: parseInt(process.env.CHECK_INTERVAL) || 5,
                niveisAlerta: NIVEIS_ALERTA_DEFAULT,
                ativo: process.env.AUTO_START === 'true'
            }
        };
        await fs.writeJson(CONFIG_FILE, configDefault);
    }
}

// Função para ler produtos
async function lerProdutos() {
    try {
        return await fs.readJson(DADOS_FILE);
    } catch (error) {
        console.error('Erro ao ler produtos:', error);
        return [];
    }
}

// Função para salvar produtos
async function salvarProdutos(produtos) {
    try {
        await fs.writeJson(DADOS_FILE, produtos, { spaces: 2 });
        return true;
    } catch (error) {
        console.error('Erro ao salvar produtos:', error);
        return false;
    }
}

// Funções do sistema avançado
async function lerConfiguracoes() {
    try {
        return await fs.readJson(CONFIG_FILE);
    } catch (error) {
        console.error('Erro ao ler configurações:', error);
        return null;
    }
}

async function salvarConfiguracoes(config) {
    try {
        await fs.writeJson(CONFIG_FILE, config, { spaces: 2 });
        return true;
    } catch (error) {
        console.error('Erro ao salvar configurações:', error);
        return false;
    }
}

async function lerHistorico() {
    try {
        return await fs.readJson(HISTORICO_FILE);
    } catch (error) {
        console.error('Erro ao ler histórico:', error);
        return {};
    }
}

async function salvarHistorico(historico) {
    try {
        await fs.writeJson(HISTORICO_FILE, historico, { spaces: 2 });
        return true;
    } catch (error) {
        console.error('Erro ao salvar histórico:', error);
        return false;
    }
}

// Função para calcular dias restantes
function calcularDiasRestantes(dataValidade) {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    
    const validade = new Date(dataValidade);
    validade.setHours(0, 0, 0, 0);
    
    const diferenca = validade - hoje;
    return Math.ceil(diferenca / (1000 * 60 * 60 * 24));
}

// Função para determinar nível de alerta
function determinarNivelAlerta(diasRestantes, niveisAlerta) {
    for (const nivel of niveisAlerta) {
        if (nivel.ativo && diasRestantes <= nivel.dias) {
            return nivel;
        }
    }
    return null;
}

// Função para verificar se já foi notificado
function jaFoiNotificado(produtoId, nivel, historico) {
    const chave = `${produtoId}_${nivel.dias}`;
    return historico[chave] ? true : false;
}

// Função para marcar como notificado
function marcarComoNotificado(produtoId, nivel, historico) {
    const chave = `${produtoId}_${nivel.dias}`;
    historico[chave] = {
        dataNotificacao: new Date().toISOString(),
        nivel: nivel.nome,
        diasRestantes: nivel.dias,
        produto: produtoId
    };
}

// Função para enviar WhatsApp
function enviarWhatsApp(mensagem, config) {
    return new Promise((resolve) => {
        if (!config.whatsapp.ativo) {
            resolve({ sucesso: false, resposta: 'WhatsApp desativado' });
            return;
        }
        
        const url = `https://api.callmebot.com/whatsapp.php?phone=${config.whatsapp.telefone}&text=${encodeURIComponent(mensagem)}&apikey=${config.whatsapp.apiKey}`;
        
        https.get(url, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                const sucesso = data.includes('Message queued');
                resolve({ sucesso, resposta: data, plataforma: 'WhatsApp' });
            });
        }).on('error', () => {
            resolve({ sucesso: false, resposta: 'Erro de conexão', plataforma: 'WhatsApp' });
        });
    });
}

// Função para enviar Telegram
function enviarTelegram(mensagem, config) {
    return new Promise((resolve) => {
        if (!config.telegram.ativo || !config.telegram.botToken) {
            resolve({ sucesso: false, resposta: 'Telegram não configurado' });
            return;
        }
        
        const url = `https://api.telegram.org/bot${config.telegram.botToken}/sendMessage?chat_id=${config.telegram.chatId}&text=${encodeURIComponent(mensagem)}`;
        
        https.get(url, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const response = JSON.parse(data);
                    resolve({ 
                        sucesso: response.ok, 
                        resposta: response.ok ? 'Enviado' : response.description,
                        plataforma: 'Telegram'
                    });
                } catch (error) {
                    resolve({ sucesso: false, resposta: 'Erro de resposta', plataforma: 'Telegram' });
                }
            });
        }).on('error', () => {
            resolve({ sucesso: false, resposta: 'Erro de conexão', plataforma: 'Telegram' });
        });
    });
}

// Função para gerar mensagem personalizada
function gerarMensagem(produto, nivel, diasRestantes) {
    const agora = new Date().toLocaleString('pt-BR');
    
    let mensagem = `${nivel.emoji} ALERTA DE VALIDADE - ${nivel.nome} ${nivel.emoji}\n\n`;
    
    if (nivel.dias === 0) {
        mensagem += `🚨 PRODUTO VENCE HOJE! 🚨\n\n`;
    } else if (nivel.dias === 1) {
        mensagem += `⚠️ PRODUTO VENCE AMANHÃ! ⚠️\n\n`;
    } else if (nivel.dias <= 5) {
        mensagem += `🔴 ATENÇÃO URGENTE! 🔴\n\n`;
    } else if (nivel.dias <= 15) {
        mensagem += `🟡 ATENÇÃO IMPORTANTE! 🟡\n\n`;
    } else {
        mensagem += `📋 LEMBRETE ANTECIPADO 📋\n\n`;
    }
    
    mensagem += `📦 Produto: ${produto.nome}\n`;
    mensagem += `🏷️ Categoria: ${produto.categoria}\n`;
    mensagem += `📅 Data de Validade: ${new Date(produto.dataValidade).toLocaleDateString('pt-BR')}\n`;
    mensagem += `⏰ Dias restantes: ${diasRestantes}\n`;
    
    if (produto.observacoes) {
        mensagem += `📝 Observações: ${produto.observacoes}\n`;
    }
    
    mensagem += '\n';
    if (nivel.dias === 0) {
        mensagem += `🚨 AÇÃO IMEDIATA NECESSÁRIA!\n`;
        mensagem += `▶️ Use o produto HOJE ou descarte com segurança\n`;
    } else if (nivel.dias === 1) {
        mensagem += `⚠️ AÇÃO NECESSÁRIA AMANHÃ!\n`;
        mensagem += `▶️ Prepare-se para usar ou descartar\n`;
    } else if (nivel.dias <= 5) {
        mensagem += `🔴 PLANEJE O USO PARA OS PRÓXIMOS ${diasRestantes} DIAS\n`;
        mensagem += `▶️ Priorize este produto\n`;
    } else if (nivel.dias <= 15) {
        mensagem += `🟡 PLANEJE O USO PARA AS PRÓXIMAS 2 SEMANAS\n`;
        mensagem += `▶️ Organize seu consumo\n`;
    } else {
        mensagem += `📋 LEMBRETE ANTECIPADO\n`;
        mensagem += `▶️ Mantenha na sua agenda\n`;
    }
    
    mensagem += `\n⏰ ${agora}`;
    mensagem += '\n🌐 Sistema Web de Controle de Validades';
    
    return mensagem;
}

// Função principal de verificação automática
async function verificarENotificar() {
    const timestamp = new Date().toLocaleString('pt-BR');
    console.log(`🔍 Verificação automática: ${timestamp}`);
    
    const produtos = await lerProdutos();
    const historico = await lerHistorico();
    const config = await lerConfiguracoes();
    
    if (!config || produtos.length === 0) {
        console.log('📋 Nenhum produto cadastrado ou erro na configuração');
        return { produtosVerificados: 0, notificacoesEnviadas: 0 };
    }
    
    let notificacoesEnviadas = 0;
    let produtosVerificados = 0;
    
    for (const produto of produtos) {
        produtosVerificados++;
        const diasRestantes = calcularDiasRestantes(produto.dataValidade);
        const nivel = determinarNivelAlerta(diasRestantes, config.sistema.niveisAlerta);
        
        console.log(`📦 ${produto.nome}: ${diasRestantes} dias restantes`);
        
        if (!nivel) {
            console.log(`   ✅ Ainda não precisa de alerta`);
            continue;
        }
        
        if (jaFoiNotificado(produto.id, nivel, historico)) {
            console.log(`   ⏭️ Já notificado no nível ${nivel.nome}`);
            continue;
        }
        
        console.log(`   📱 Enviando alerta: ${nivel.nome}`);
        const mensagem = gerarMensagem(produto, nivel, diasRestantes);
        
        // Enviar notificações
        const resultadoWhatsApp = await enviarWhatsApp(mensagem, config);
        let resultadoTelegram = null;
        
        if (config.telegram.ativo) {
            resultadoTelegram = await enviarTelegram(mensagem, config);
        }
        
        const algumSucesso = resultadoWhatsApp.sucesso || (resultadoTelegram && resultadoTelegram.sucesso);
        
        if (algumSucesso) {
            marcarComoNotificado(produto.id, nivel, historico);
            notificacoesEnviadas++;
            console.log(`   ✅ Notificação enviada com sucesso!`);
        } else {
            console.log(`   ❌ Falha no envio`);
        }
        
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    if (notificacoesEnviadas > 0) {
        await salvarHistorico(historico);
    }
    
    console.log(`📊 Verificação concluída: ${produtosVerificados} produtos, ${notificacoesEnviadas} notificações\n`);
    
    return { produtosVerificados, notificacoesEnviadas, timestamp };
}

// Rotas para páginas
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// API - Listar todos os produtos
app.get('/api/produtos', async (req, res) => {
    try {
        const produtos = await lerProdutos();
        res.json(produtos);
    } catch (error) {
        res.status(500).json({ erro: 'Erro ao buscar produtos' });
    }
});

// API - Adicionar produto
app.post('/api/produtos', async (req, res) => {
    try {
        const { nome, categoria, dataValidade, observacoes } = req.body;
        
        if (!nome || !dataValidade) {
            return res.status(400).json({ erro: 'Nome e data de validade são obrigatórios' });
        }

        const produtos = await lerProdutos();
        const novaId = Date.now().toString();
        
        const novoProduto = {
            id: novaId,
            nome,
            categoria: categoria || 'Geral',
            dataValidade,
            observacoes: observacoes || '',
            dataCadastro: moment().format('YYYY-MM-DD HH:mm:ss'),
            notificado: false
        };

        produtos.push(novoProduto);
        
        if (await salvarProdutos(produtos)) {
            res.json({ sucesso: true, produto: novoProduto });
        } else {
            res.status(500).json({ erro: 'Erro ao salvar produto' });
        }
    } catch (error) {
        res.status(500).json({ erro: 'Erro interno do servidor' });
    }
});

// API - Atualizar produto
app.put('/api/produtos/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { nome, categoria, dataValidade, observacoes } = req.body;
        
        const produtos = await lerProdutos();
        const indice = produtos.findIndex(p => p.id === id);
        
        if (indice === -1) {
            return res.status(404).json({ erro: 'Produto não encontrado' });
        }

        produtos[indice] = {
            ...produtos[indice],
            nome: nome || produtos[indice].nome,
            categoria: categoria || produtos[indice].categoria,
            dataValidade: dataValidade || produtos[indice].dataValidade,
            observacoes: observacoes || produtos[indice].observacoes,
            dataAtualizacao: moment().format('YYYY-MM-DD HH:mm:ss')
        };

        if (await salvarProdutos(produtos)) {
            res.json({ sucesso: true, produto: produtos[indice] });
        } else {
            res.status(500).json({ erro: 'Erro ao atualizar produto' });
        }
    } catch (error) {
        res.status(500).json({ erro: 'Erro interno do servidor' });
    }
});

// API - Deletar produto
app.delete('/api/produtos/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const produtos = await lerProdutos();
        const produtosFiltrados = produtos.filter(p => p.id !== id);
        
        if (produtos.length === produtosFiltrados.length) {
            return res.status(404).json({ erro: 'Produto não encontrado' });
        }

        if (await salvarProdutos(produtosFiltrados)) {
            res.json({ sucesso: true });
        } else {
            res.status(500).json({ erro: 'Erro ao deletar produto' });
        }
    } catch (error) {
        res.status(500).json({ erro: 'Erro interno do servidor' });
    }
});

// API para n8n - Verificar produtos próximos do vencimento
app.get('/api/n8n/verificar-validades', async (req, res) => {
    try {
        const produtos = await lerProdutos();
        const hoje = moment();
        const produtosVencendo = [];

        produtos.forEach(produto => {
            const dataValidade = moment(produto.dataValidade);
            const diasRestantes = dataValidade.diff(hoje, 'days');
            
            // Produtos que vencem em 30 dias ou menos
            if (diasRestantes <= 30 && diasRestantes >= 0) {
                produtosVencendo.push({
                    ...produto,
                    diasRestantes,
                    dataVencimento: dataValidade.format('DD/MM/YYYY'),
                    urgencia: diasRestantes <= 7 ? 'alta' : diasRestantes <= 15 ? 'media' : 'baixa'
                });
            }
        });

        res.json({
            total: produtosVencendo.length,
            produtos: produtosVencendo,
            dataVerificacao: hoje.format('DD/MM/YYYY HH:mm:ss')
        });
    } catch (error) {
        res.status(500).json({ erro: 'Erro ao verificar validades' });
    }
});

// API para marcar produto como notificado
app.post('/api/n8n/marcar-notificado/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const produtos = await lerProdutos();
        const indice = produtos.findIndex(p => p.id === id);
        
        if (indice !== -1) {
            produtos[indice].notificado = true;
            produtos[indice].dataNotificacao = moment().format('YYYY-MM-DD HH:mm:ss');
            await salvarProdutos(produtos);
        }

        res.json({ sucesso: true });
    } catch (error) {
        res.status(500).json({ erro: 'Erro ao marcar como notificado' });
    }
});

// === NOVAS APIs DO SISTEMA AVANÇADO ===

// API - Obter configurações
app.get('/api/configuracoes', async (req, res) => {
    try {
        const config = await lerConfiguracoes();
        res.json(config);
    } catch (error) {
        res.status(500).json({ erro: 'Erro ao buscar configurações' });
    }
});

// API - Salvar configurações
app.post('/api/configuracoes', async (req, res) => {
    try {
        const novaConfig = req.body;
        
        if (await salvarConfiguracoes(novaConfig)) {
            // Reiniciar sistema de automação se necessário
            if (sistemaAtivo && intervaloPrincipal) {
                clearInterval(intervaloPrincipal);
                sistemaAtivo = false;
            }
            
            if (novaConfig.sistema.ativo) {
                const intervalo = novaConfig.sistema.intervaloMinutos * 60 * 1000;
                intervaloPrincipal = setInterval(verificarENotificar, intervalo);
                sistemaAtivo = true;
                console.log(`🚀 Sistema reiniciado com intervalo de ${novaConfig.sistema.intervaloMinutos} minutos`);
            }
            
            res.json({ sucesso: true });
        } else {
            res.status(500).json({ erro: 'Erro ao salvar configurações' });
        }
    } catch (error) {
        res.status(500).json({ erro: 'Erro ao processar configurações' });
    }
});

// API - Iniciar/Parar sistema automático
app.post('/api/sistema/:acao', async (req, res) => {
    try {
        const { acao } = req.params;
        const config = await lerConfiguracoes();
        
        if (acao === 'iniciar') {
            if (!sistemaAtivo) {
                const intervalo = config.sistema.intervaloMinutos * 60 * 1000;
                intervaloPrincipal = setInterval(verificarENotificar, intervalo);
                sistemaAtivo = true;
                
                // Atualizar config
                config.sistema.ativo = true;
                await salvarConfiguracoes(config);
                
                console.log(`🚀 Sistema iniciado com intervalo de ${config.sistema.intervaloMinutos} minutos`);
                
                // Executar verificação imediatamente
                const resultado = await verificarENotificar();
                
                res.json({ 
                    sucesso: true, 
                    status: 'Sistema iniciado',
                    intervalo: config.sistema.intervaloMinutos,
                    ultimaVerificacao: resultado
                });
            } else {
                res.json({ sucesso: true, status: 'Sistema já está ativo' });
            }
        } else if (acao === 'parar') {
            if (sistemaAtivo && intervaloPrincipal) {
                clearInterval(intervaloPrincipal);
                sistemaAtivo = false;
                intervaloPrincipal = null;
                
                // Atualizar config
                config.sistema.ativo = false;
                await salvarConfiguracoes(config);
                
                console.log('🛑 Sistema parado');
                res.json({ sucesso: true, status: 'Sistema parado' });
            } else {
                res.json({ sucesso: true, status: 'Sistema já estava parado' });
            }
        } else {
            res.status(400).json({ erro: 'Ação inválida. Use: iniciar ou parar' });
        }
    } catch (error) {
        res.status(500).json({ erro: 'Erro ao controlar sistema' });
    }
});

// API - Status do sistema
app.get('/api/sistema/status', async (req, res) => {
    try {
        const config = await lerConfiguracoes();
        const produtos = await lerProdutos();
        const historico = await lerHistorico();
        
        // Calcular estatísticas
        const agora = new Date();
        let produtosVencendo = {
            hoje: 0,
            umDia: 0,
            cincoDias: 0,
            quinzeDias: 0,
            trintaDias: 0,
            total: 0
        };
        
        produtos.forEach(produto => {
            const diasRestantes = calcularDiasRestantes(produto.dataValidade);
            if (diasRestantes <= 0) produtosVencendo.hoje++;
            else if (diasRestantes <= 1) produtosVencendo.umDia++;
            else if (diasRestantes <= 5) produtosVencendo.cincoDias++;
            else if (diasRestantes <= 15) produtosVencendo.quinzeDias++;
            else if (diasRestantes <= 30) produtosVencendo.trintaDias++;
            
            if (diasRestantes <= 30) produtosVencendo.total++;
        });
        
        const totalNotificacoes = Object.keys(historico).length;
        
        res.json({
            sistemaAtivo,
            intervaloMinutos: config.sistema.intervaloMinutos,
            ultimaVerificacao: sistemaAtivo ? new Date().toISOString() : null,
            totalProdutos: produtos.length,
            produtosVencendo,
            totalNotificacoes,
            plataformas: {
                whatsapp: config.whatsapp.ativo,
                telegram: config.telegram.ativo
            },
            niveisAlerta: config.sistema.niveisAlerta.filter(n => n.ativo).length
        });
    } catch (error) {
        res.status(500).json({ erro: 'Erro ao obter status' });
    }
});

// API - Histórico de notificações
app.get('/api/historico', async (req, res) => {
    try {
        const historico = await lerHistorico();
        const produtos = await lerProdutos();
        
        // Enriquecer histórico com dados dos produtos
        const historicoDetalhado = Object.entries(historico).map(([chave, dados]) => {
            const produto = produtos.find(p => p.id === dados.produto);
            return {
                ...dados,
                chave,
                nomeProduto: produto ? produto.nome : 'Produto não encontrado',
                categoriaProduto: produto ? produto.categoria : 'N/A'
            };
        }).sort((a, b) => new Date(b.dataNotificacao) - new Date(a.dataNotificacao));
        
        res.json(historicoDetalhado);
    } catch (error) {
        res.status(500).json({ erro: 'Erro ao buscar histórico' });
    }
});

// API - Testar notificação manual
app.post('/api/testar-notificacao', async (req, res) => {
    try {
        const { tipo, mensagem } = req.body;
        const config = await lerConfiguracoes();
        
        const mensagemTeste = mensagem || `🧪 TESTE MANUAL\n\nSistema Web de Controle de Validades\n\nTeste realizado em ${new Date().toLocaleString('pt-BR')}`;
        
        let resultado = null;
        
        if (tipo === 'whatsapp' || !tipo) {
            resultado = await enviarWhatsApp(mensagemTeste, config);
        } else if (tipo === 'telegram') {
            resultado = await enviarTelegram(mensagemTeste, config);
        } else {
            return res.status(400).json({ erro: 'Tipo inválido. Use: whatsapp ou telegram' });
        }
        
        res.json({ 
            sucesso: resultado.sucesso, 
            plataforma: resultado.plataforma,
            resposta: resultado.resposta 
        });
    } catch (error) {
        res.status(500).json({ erro: 'Erro ao enviar teste' });
    }
});

// API - Executar verificação manual
app.post('/api/verificar-agora', async (req, res) => {
    try {
        const resultado = await verificarENotificar();
        res.json({
            sucesso: true,
            ...resultado
        });
    } catch (error) {
        res.status(500).json({ erro: 'Erro ao executar verificação' });
    }
});

// API - Dashboard com estatísticas
app.get('/api/dashboard', async (req, res) => {
    try {
        const produtos = await lerProdutos();
        const historico = await lerHistorico();
        const config = await lerConfiguracoes();
        
        // Estatísticas por categoria
        const categorias = {};
        const urgencias = { alta: 0, media: 0, baixa: 0, ok: 0 };
        
        produtos.forEach(produto => {
            // Categorias
            if (!categorias[produto.categoria]) {
                categorias[produto.categoria] = { total: 0, vencendo: 0 };
            }
            categorias[produto.categoria].total++;
            
            // Urgências
            const diasRestantes = calcularDiasRestantes(produto.dataValidade);
            const nivel = determinarNivelAlerta(diasRestantes, config.sistema.niveisAlerta);
            
            if (nivel) {
                categorias[produto.categoria].vencendo++;
                
                if (nivel.dias <= 5) urgencias.alta++;
                else if (nivel.dias <= 15) urgencias.media++;
                else urgencias.baixa++;
            } else {
                urgencias.ok++;
            }
        });
        
        // Histórico dos últimos 30 dias
        const ultimos30Dias = {};
        const dataLimite = new Date();
        dataLimite.setDate(dataLimite.getDate() - 30);
        
        Object.values(historico).forEach(notificacao => {
            const data = new Date(notificacao.dataNotificacao);
            if (data >= dataLimite) {
                const dia = data.toISOString().split('T')[0];
                ultimos30Dias[dia] = (ultimos30Dias[dia] || 0) + 1;
            }
        });
        
        res.json({
            totalProdutos: produtos.length,
            totalCategorias: Object.keys(categorias).length,
            totalNotificacoes: Object.keys(historico).length,
            sistemaAtivo,
            categorias,
            urgencias,
            notificacoesPorDia: ultimos30Dias,
            ultimaVerificacao: sistemaAtivo ? new Date().toISOString() : null
        });
    } catch (error) {
        res.status(500).json({ erro: 'Erro ao gerar dashboard' });
    }
});

// Inicializar servidor
async function iniciarServidor() {
    await inicializarDados();
    
    // Verificar se deve iniciar sistema automático
    const config = await lerConfiguracoes();
    if (config && config.sistema.ativo) {
        const intervalo = config.sistema.intervaloMinutos * 60 * 1000;
        intervaloPrincipal = setInterval(verificarENotificar, intervalo);
        sistemaAtivo = true;
        console.log(`🤖 Sistema automático iniciado (${config.sistema.intervaloMinutos} min)`);
        
        // Executar verificação inicial após 10 segundos
        setTimeout(verificarENotificar, 10000);
    }
    
    app.listen(PORT, () => {
        const baseUrl = process.env.NODE_ENV === 'production' 
            ? `https://${process.env.HEROKU_APP_NAME || process.env.RAILWAY_APP_NAME || 'sua-app'}.herokuapp.com`
            : `http://localhost:${PORT}`;
            
        console.log(`🚀 Servidor Web rodando na porta ${PORT}`);
        console.log(`🌐 URL principal: ${baseUrl}`);
        console.log(`📊 Dashboard: ${baseUrl}/dashboard`);
        console.log(`⚙️ Configurações: ${baseUrl}/admin`);
        console.log(`🔗 API: ${baseUrl}/api/`);
        console.log(`📱 Sistema automático: ${sistemaAtivo ? '✅ ATIVO' : '❌ INATIVO'}`);
        console.log(`🔧 Ambiente: ${process.env.NODE_ENV || 'development'}`);
    });
}

iniciarServidor().catch(console.error); 