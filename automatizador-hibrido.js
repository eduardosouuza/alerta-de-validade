const fs = require('fs');
const https = require('https');
const path = require('path');

console.log('🤖 AUTOMATIZADOR HÍBRIDO - WhatsApp + Telegram');
console.log('===============================================\n');

// Função para carregar configurações
function carregarConfiguracoes() {
    const configCompleta = path.join(__dirname, 'config-completa.json');
    const configWhatsApp = path.join(__dirname, 'config-whatsapp.json');
    
    let config = {
        whatsapp: {
            telefone: '555184512105',
            apiKey: '4852876',
            ativo: true
        },
        telegram: {
            botToken: '',
            chatId: '',
            ativo: false
        }
    };
    
    // Tentar carregar configuração completa primeiro
    if (fs.existsSync(configCompleta)) {
        try {
            const configCarregada = JSON.parse(fs.readFileSync(configCompleta, 'utf8'));
            config = { ...config, ...configCarregada };
        } catch (error) {
            console.log('⚠️  Erro ao carregar config completa:', error.message);
        }
    }
    
    // Tentar carregar config WhatsApp separada
    if (fs.existsSync(configWhatsApp)) {
        try {
            const whatsappConfig = JSON.parse(fs.readFileSync(configWhatsApp, 'utf8'));
            config.whatsapp = { ...config.whatsapp, ...whatsappConfig };
        } catch (error) {
            console.log('⚠️  Erro ao carregar config WhatsApp:', error.message);
        }
    }
    
    return config;
}

const CONFIG = carregarConfiguracoes();
const ARQUIVO_PRODUTOS = path.join(__dirname, 'dados', 'produtos.json');

// Função para enviar WhatsApp
function enviarWhatsApp(mensagem) {
    return new Promise((resolve) => {
        if (!CONFIG.whatsapp.ativo) {
            resolve({ sucesso: false, resposta: 'WhatsApp desativado' });
            return;
        }
        
        const url = `https://api.callmebot.com/whatsapp.php?phone=${CONFIG.whatsapp.telefone}&text=${encodeURIComponent(mensagem)}&apikey=${CONFIG.whatsapp.apiKey}`;
        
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
function enviarTelegram(mensagem) {
    return new Promise((resolve) => {
        if (!CONFIG.telegram.ativo || !CONFIG.telegram.botToken) {
            resolve({ sucesso: false, resposta: 'Telegram não configurado' });
            return;
        }
        
        const url = `https://api.telegram.org/bot${CONFIG.telegram.botToken}/sendMessage?chat_id=${CONFIG.telegram.chatId}&text=${encodeURIComponent(mensagem)}`;
        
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

// Função para enviar para ambas as plataformas
async function enviarParaTodasPlataformas(mensagem) {
    const resultados = [];
    
    console.log('📱 Enviando notificação...');
    
    // WhatsApp
    if (CONFIG.whatsapp.ativo) {
        console.log('📱 Tentando WhatsApp...');
        const resultadoWhatsApp = await enviarWhatsApp(mensagem);
        resultados.push(resultadoWhatsApp);
        
        if (resultadoWhatsApp.sucesso) {
            console.log('✅ WhatsApp: Enviado com sucesso!');
        } else {
            console.log('❌ WhatsApp: Falhou -', resultadoWhatsApp.resposta);
        }
    }
    
    // Telegram
    if (CONFIG.telegram.ativo && CONFIG.telegram.botToken) {
        console.log('🤖 Tentando Telegram...');
        const resultadoTelegram = await enviarTelegram(mensagem);
        resultados.push(resultadoTelegram);
        
        if (resultadoTelegram.sucesso) {
            console.log('✅ Telegram: Enviado com sucesso!');
        } else {
            console.log('❌ Telegram: Falhou -', resultadoTelegram.resposta);
        }
    }
    
    // Pausa entre envios
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    return resultados;
}

// Função para verificar validades (reutilizada)
function verificarValidades() {
    console.log(`🔍 Verificando validades... [${new Date().toLocaleString('pt-BR')}]`);
    
    let produtos = [];
    try {
        if (fs.existsSync(ARQUIVO_PRODUTOS)) {
            produtos = JSON.parse(fs.readFileSync(ARQUIVO_PRODUTOS, 'utf8'));
        }
    } catch (error) {
        console.log('❌ Erro ao ler produtos:', error.message);
        return [];
    }
    
    const produtosVencendo = [];
    const hoje = new Date();
    
    produtos.forEach(produto => {
        const validade = new Date(produto.dataValidade);
        const diasRestantes = Math.ceil((validade - hoje) / (1000 * 60 * 60 * 24));
        
        if (diasRestantes <= 30 && diasRestantes >= 0) {
            let urgencia = 'baixa';
            if (diasRestantes <= 7) urgencia = 'alta';
            else if (diasRestantes <= 15) urgencia = 'media';
            
            produtosVencendo.push({
                ...produto,
                diasRestantes,
                urgencia,
                dataVencimento: validade.toLocaleDateString('pt-BR')
            });
        }
    });
    
    console.log(`📦 Encontrados ${produtosVencendo.length} produtos próximos do vencimento`);
    return produtosVencendo;
}

// Função para gerar mensagem
function gerarMensagem(produto) {
    let emoji = '📅';
    if (produto.urgencia === 'alta') emoji = '🚨';
    else if (produto.urgencia === 'media') emoji = '⚡';
    
    let mensagem = `${emoji} ALERTA DE VALIDADE ${emoji}\n\n`;
    mensagem += `📦 Produto: ${produto.nome}\n`;
    mensagem += `🏷️ Categoria: ${produto.categoria}\n`;
    mensagem += `📅 Vence em: ${produto.dataVencimento}\n`;
    mensagem += `⏰ Dias restantes: ${produto.diasRestantes}\n`;
    
    if (produto.observacoes) {
        mensagem += `📝 Observações: ${produto.observacoes}\n`;
    }
    
    if (produto.diasRestantes <= 3) {
        mensagem += `\n🚨 URGENTE - Produto vence em ${produto.diasRestantes} dias!`;
    } else if (produto.diasRestantes <= 7) {
        mensagem += `\n⚠️ ATENÇÃO - Produto vence em ${produto.diasRestantes} dias`;
    } else {
        mensagem += `\n📋 Lembrete - Produto vence em ${produto.diasRestantes} dias`;
    }
    
    mensagem += '\n\nMensagem automática do Sistema de Controle de Validades';
    
    return mensagem;
}

// Função principal
async function processarNotificacoes() {
    const produtosVencendo = verificarValidades();
    
    if (produtosVencendo.length === 0) {
        console.log('✅ Nenhum produto necessita notificação no momento');
        return;
    }
    
    console.log('📱 Processando notificações...');
    
    let produtos = [];
    try {
        produtos = JSON.parse(fs.readFileSync(ARQUIVO_PRODUTOS, 'utf8'));
    } catch (error) {
        console.log('❌ Erro ao ler produtos para atualização');
        return;
    }
    
    let notificacoesEnviadas = 0;
    
    for (const produto of produtosVencendo) {
        if (produto.notificado) {
            console.log(`⏭️ ${produto.nome} - já notificado`);
            continue;
        }
        
        const mensagem = gerarMensagem(produto);
        const resultados = await enviarParaTodasPlataformas(mensagem);
        
        // Verificar se pelo menos uma plataforma funcionou
        const algumSucesso = resultados.some(r => r.sucesso);
        
        if (algumSucesso) {
            console.log(`✅ ${produto.nome} - notificação enviada`);
            
            // Marcar como notificado
            const indice = produtos.findIndex(p => p.id === produto.id);
            if (indice !== -1) {
                produtos[indice].notificado = true;
                produtos[indice].dataNotificacao = new Date().toISOString();
            }
            
            notificacoesEnviadas++;
        } else {
            console.log(`❌ ${produto.nome} - falha em todas as plataformas`);
        }
        
        // Pausa entre produtos
        await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    // Salvar alterações
    if (notificacoesEnviadas > 0) {
        try {
            fs.writeFileSync(ARQUIVO_PRODUTOS, JSON.stringify(produtos, null, 2));
            console.log(`🎉 Total de ${notificacoesEnviadas} notificações enviadas!`);
        } catch (error) {
            console.log('❌ Erro ao salvar produtos:', error.message);
        }
    }
}

// Função de teste
async function testeCompleto() {
    console.log('🧪 TESTE COMPLETO - TODAS AS PLATAFORMAS\n');
    
    // Mostrar configuração
    console.log('📋 CONFIGURAÇÕES:');
    console.log(`📱 WhatsApp: ${CONFIG.whatsapp.ativo ? '✅ Ativo' : '❌ Inativo'} - ${CONFIG.whatsapp.telefone}`);
    console.log(`🤖 Telegram: ${CONFIG.telegram.ativo ? '✅ Ativo' : '❌ Inativo'} - ${CONFIG.telegram.chatId}\n`);
    
    // Teste básico
    const mensagemTeste = `🧪 TESTE SISTEMA HÍBRIDO\n\n📱 WhatsApp: ${CONFIG.whatsapp.ativo ? 'Configurado' : 'Desativado'}\n🤖 Telegram: ${CONFIG.telegram.ativo ? 'Configurado' : 'Desativado'}\n\n⏰ Teste: ${new Date().toLocaleString('pt-BR')}`;
    
    await enviarParaTodasPlataformas(mensagemTeste);
    
    // Processar notificações reais
    console.log('\n🔍 Verificando produtos...');
    await processarNotificacoes();
}

// Função para automação
function iniciarAutomatizacao() {
    console.log('🤖 Iniciando automatização híbrida...');
    console.log('⏰ Intervalo: a cada 6 horas');
    console.log('📱 Plataformas ativas:');
    
    if (CONFIG.whatsapp.ativo) console.log('   ✅ WhatsApp');
    if (CONFIG.telegram.ativo) console.log('   ✅ Telegram');
    
    console.log('\n✅ Automatização ativa! Pressione Ctrl+C para parar.\n');
    
    // Executar imediatamente
    processarNotificacoes();
    
    // Executar a cada 6 horas
    setInterval(processarNotificacoes, 6 * 60 * 60 * 1000);
}

// Verificar argumentos
const args = process.argv.slice(2);

if (args.includes('--teste')) {
    testeCompleto();
} else if (args.includes('--automatico')) {
    iniciarAutomatizacao();
} else {
    console.log('📋 USO:');
    console.log('  node automatizador-hibrido.js --teste      # Testar todas as plataformas');
    console.log('  node automatizador-hibrido.js --automatico # Iniciar automação completa');
    console.log('\n🚀 Executando teste por padrão...\n');
    testeCompleto();
} 