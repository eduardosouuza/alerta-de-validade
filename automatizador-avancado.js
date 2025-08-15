const fs = require('fs');
const https = require('https');
const path = require('path');

console.log('🚀 AUTOMATIZADOR AVANÇADO - MÚLTIPLAS NOTIFICAÇÕES');
console.log('==================================================\n');

// Configurações
const CONFIG = {
    telefone: '555184512105',
    apiKey: '4852876',
    intervaloVerificacao: 5 * 60 * 1000, // 5 minutos
    arquivoProdutos: path.join(__dirname, 'dados', 'produtos.json'),
    arquivoNotificacoes: path.join(__dirname, 'dados', 'historico-notificacoes.json')
};

// Níveis de alerta (em dias antes do vencimento)
const NIVEIS_ALERTA = [
    { dias: 60, nome: '2 MESES', emoji: '📅', cor: 'info' },
    { dias: 30, nome: '30 DIAS', emoji: '⚠️', cor: 'warning' },
    { dias: 15, nome: '15 DIAS', emoji: '🟡', cor: 'attention' },
    { dias: 10, nome: '10 DIAS', emoji: '🟠', cor: 'caution' },
    { dias: 5, nome: '5 DIAS', emoji: '🔴', cor: 'urgent' },
    { dias: 1, nome: '1 DIA', emoji: '🚨', cor: 'critical' },
    { dias: 0, nome: 'HOJE', emoji: '💀', cor: 'expired' }
];

// Função para carregar configuração (com suporte a Telegram)
function carregarConfiguracao() {
    const configFile = path.join(__dirname, 'config-completa.json');
    
    let config = {
        whatsapp: { telefone: CONFIG.telefone, apiKey: CONFIG.apiKey, ativo: true },
        telegram: { botToken: '', chatId: '', ativo: false }
    };
    
    if (fs.existsSync(configFile)) {
        try {
            const configCarregada = JSON.parse(fs.readFileSync(configFile, 'utf8'));
            config = { ...config, ...configCarregada };
        } catch (error) {
            console.log('⚠️  Usando configuração padrão');
        }
    }
    
    return config;
}

// Função para ler produtos
function lerProdutos() {
    try {
        if (fs.existsSync(CONFIG.arquivoProdutos)) {
            return JSON.parse(fs.readFileSync(CONFIG.arquivoProdutos, 'utf8'));
        }
        return [];
    } catch (error) {
        console.log('❌ Erro ao ler produtos:', error.message);
        return [];
    }
}

// Função para ler histórico de notificações
function lerHistoricoNotificacoes() {
    try {
        if (fs.existsSync(CONFIG.arquivoNotificacoes)) {
            return JSON.parse(fs.readFileSync(CONFIG.arquivoNotificacoes, 'utf8'));
        }
        return {};
    } catch (error) {
        console.log('⚠️  Criando novo histórico de notificações');
        return {};
    }
}

// Função para salvar histórico de notificações
function salvarHistoricoNotificacoes(historico) {
    try {
        const dir = path.dirname(CONFIG.arquivoNotificacoes);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(CONFIG.arquivoNotificacoes, JSON.stringify(historico, null, 2));
        return true;
    } catch (error) {
        console.log('❌ Erro ao salvar histórico:', error.message);
        return false;
    }
}

// Função para calcular dias restantes
function calcularDiasRestantes(dataValidade) {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0); // Zerar horas para comparação exata de dias
    
    const validade = new Date(dataValidade);
    validade.setHours(0, 0, 0, 0);
    
    const diferenca = validade - hoje;
    return Math.ceil(diferenca / (1000 * 60 * 60 * 24));
}

// Função para determinar nível de alerta
function determinarNivelAlerta(diasRestantes) {
    for (const nivel of NIVEIS_ALERTA) {
        if (diasRestantes <= nivel.dias) {
            return nivel;
        }
    }
    return null; // Produto ainda não precisa de alerta
}

// Função para verificar se já foi notificado neste nível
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
        diasRestantes: nivel.dias
    };
}

// Função para enviar WhatsApp
function enviarWhatsApp(mensagem) {
    return new Promise((resolve) => {
        const url = `https://api.callmebot.com/whatsapp.php?phone=${CONFIG.telefone}&text=${encodeURIComponent(mensagem)}&apikey=${CONFIG.apiKey}`;
        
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

// Função para gerar mensagem personalizada por nível
function gerarMensagem(produto, nivel, diasRestantes) {
    const agora = new Date().toLocaleString('pt-BR');
    
    let mensagem = `${nivel.emoji} ALERTA DE VALIDADE - ${nivel.nome} ${nivel.emoji}\n\n`;
    
    // Cabeçalho específico por urgência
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
    
    // Informações do produto
    mensagem += `📦 Produto: ${produto.nome}\n`;
    mensagem += `🏷️ Categoria: ${produto.categoria}\n`;
    mensagem += `📅 Data de Validade: ${new Date(produto.dataValidade).toLocaleDateString('pt-BR')}\n`;
    mensagem += `⏰ Dias restantes: ${diasRestantes}\n`;
    
    if (produto.observacoes) {
        mensagem += `📝 Observações: ${produto.observacoes}\n`;
    }
    
    // Instruções específicas por urgência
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
    
    // Próximo alerta
    const proximoNivel = NIVEIS_ALERTA.find(n => n.dias < nivel.dias);
    if (proximoNivel) {
        mensagem += `\n📅 Próximo alerta: ${proximoNivel.nome}`;
    }
    
    mensagem += `\n\n⏰ ${agora}`;
    mensagem += '\n🤖 Sistema Avançado de Controle de Validades';
    
    return mensagem;
}

// Função principal de verificação
async function verificarENotificar() {
    const timestamp = new Date().toLocaleString('pt-BR');
    console.log(`🔍 Verificação automática: ${timestamp}`);
    
    const produtos = lerProdutos();
    const historico = lerHistoricoNotificacoes();
    const config = carregarConfiguracao();
    
    if (produtos.length === 0) {
        console.log('📋 Nenhum produto cadastrado');
        return;
    }
    
    let notificacoesEnviadas = 0;
    let produtosVerificados = 0;
    
    for (const produto of produtos) {
        produtosVerificados++;
        const diasRestantes = calcularDiasRestantes(produto.dataValidade);
        const nivel = determinarNivelAlerta(diasRestantes);
        
        // Log de verificação
        console.log(`📦 ${produto.nome}: ${diasRestantes} dias restantes`);
        
        if (!nivel) {
            console.log(`   ✅ Ainda não precisa de alerta`);
            continue;
        }
        
        if (jaFoiNotificado(produto.id, nivel, historico)) {
            console.log(`   ⏭️ Já notificado no nível ${nivel.nome}`);
            continue;
        }
        
        // Gerar e enviar notificação
        console.log(`   📱 Enviando alerta: ${nivel.nome}`);
        const mensagem = gerarMensagem(produto, nivel, diasRestantes);
        
        // Enviar para WhatsApp
        const resultadoWhatsApp = await enviarWhatsApp(mensagem);
        
        // Enviar para Telegram se configurado
        let resultadoTelegram = null;
        if (config.telegram.ativo) {
            resultadoTelegram = await enviarTelegram(mensagem, config);
        }
        
        // Verificar se pelo menos uma plataforma funcionou
        const algumSucesso = resultadoWhatsApp.sucesso || (resultadoTelegram && resultadoTelegram.sucesso);
        
        if (algumSucesso) {
            marcarComoNotificado(produto.id, nivel, historico);
            notificacoesEnviadas++;
            console.log(`   ✅ Notificação enviada com sucesso!`);
        } else {
            console.log(`   ❌ Falha no envio`);
        }
        
        // Pausa entre produtos para não sobrecarregar APIs
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    // Salvar histórico atualizado
    if (notificacoesEnviadas > 0) {
        salvarHistoricoNotificacoes(historico);
    }
    
    // Relatório da verificação
    console.log(`📊 Verificação concluída:`);
    console.log(`   📦 Produtos verificados: ${produtosVerificados}`);
    console.log(`   📱 Notificações enviadas: ${notificacoesEnviadas}`);
    console.log(`   ⏰ Próxima verificação em 5 minutos\n`);
}

// Função para relatório de status
function relatorioStatus() {
    console.log('📊 RELATÓRIO DE STATUS\n');
    
    const produtos = lerProdutos();
    const historico = lerHistoricoNotificacoes();
    const config = carregarConfiguracao();
    
    console.log('🔧 CONFIGURAÇÕES:');
    console.log(`   📱 WhatsApp: ${config.whatsapp.ativo ? '✅ Ativo' : '❌ Inativo'} - ${config.whatsapp.telefone}`);
    console.log(`   🤖 Telegram: ${config.telegram.ativo ? '✅ Ativo' : '❌ Inativo'} - ${config.telegram.chatId}`);
    console.log(`   ⏰ Intervalo: ${CONFIG.intervaloVerificacao / (1000 * 60)} minutos`);
    console.log(`   📦 Produtos cadastrados: ${produtos.length}\n`);
    
    if (produtos.length > 0) {
        console.log('📋 NÍVEIS DE ALERTA CONFIGURADOS:');
        NIVEIS_ALERTA.forEach(nivel => {
            console.log(`   ${nivel.emoji} ${nivel.nome}: ${nivel.dias} dias antes`);
        });
        console.log('');
        
        console.log('📦 STATUS DOS PRODUTOS:');
        produtos.forEach(produto => {
            const diasRestantes = calcularDiasRestantes(produto.dataValidade);
            const nivel = determinarNivelAlerta(diasRestantes);
            const status = nivel ? nivel.emoji + ' ' + nivel.nome : '✅ OK';
            
            console.log(`   📦 ${produto.nome}: ${diasRestantes} dias - ${status}`);
        });
        console.log('');
    }
    
    const totalNotificacoes = Object.keys(historico).length;
    console.log(`📱 Total de notificações enviadas: ${totalNotificacoes}\n`);
}

// Função para teste manual
async function testeManual() {
    console.log('🧪 TESTE MANUAL DO SISTEMA AVANÇADO\n');
    
    relatorioStatus();
    
    console.log('🚀 Executando verificação manual...\n');
    await verificarENotificar();
    
    console.log('✅ Teste concluído!');
}

// Função para iniciar automação
function iniciarAutomatizacao() {
    console.log('🤖 INICIANDO AUTOMAÇÃO AVANÇADA\n');
    
    relatorioStatus();
    
    console.log('✅ Sistema ativo! Verificando a cada 5 minutos...');
    console.log('📱 Níveis de alerta: 2 meses, 30d, 15d, 10d, 5d, 1d, hoje');
    console.log('🛑 Pressione Ctrl+C para parar\n');
    
    // Executar imediatamente
    verificarENotificar();
    
    // Executar a cada 5 minutos
    setInterval(verificarENotificar, CONFIG.intervaloVerificacao);
}

// Processar argumentos da linha de comando
const args = process.argv.slice(2);

if (args.includes('--teste')) {
    testeManual();
} else if (args.includes('--automatico')) {
    iniciarAutomatizacao();
} else if (args.includes('--status')) {
    relatorioStatus();
} else {
    console.log('📋 USO:');
    console.log('  node automatizador-avancado.js --teste      # Executar teste manual');
    console.log('  node automatizador-avancado.js --automatico # Iniciar automação (5 min)');
    console.log('  node automatizador-avancado.js --status     # Ver relatório de status');
    console.log('\n🚀 Executando teste por padrão...\n');
    testeManual();
} 