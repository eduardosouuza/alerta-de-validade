const fs = require('fs');
const https = require('https');
const http = require('http');
const path = require('path');

console.log('🤖 AUTOMATIZADOR DE VALIDADES');
console.log('============================\n');

// Função para carregar configuração dinâmica
function carregarConfiguracao() {
    const configFile = path.join(__dirname, 'config-whatsapp.json');
    
    // Configuração padrão
    let config = {
        telefone: '555184512105',
        apiKey: '4852876',
        tipo: 'individual'
    };
    
    // Tentar carregar configuração personalizada
    if (fs.existsSync(configFile)) {
        try {
            const configPersonalizada = JSON.parse(fs.readFileSync(configFile, 'utf8'));
            config = { ...config, ...configPersonalizada };
        } catch (error) {
            console.log('⚠️  Usando configuração padrão. Erro:', error.message);
        }
    }
    
    return config;
}

// Configurações dinâmicas
function obterConfig() {
    const whatsappConfig = carregarConfiguracao();
    
    return {
        telefone: whatsappConfig.telefone,
        apiKey: whatsappConfig.apiKey,
        tipo: whatsappConfig.tipo || 'individual',
        intervaloPadrao: 6 * 60 * 60 * 1000, // 6 horas
        arquivoProdutos: path.join(__dirname, 'dados', 'produtos.json')
    };
}

const CONFIG = obterConfig();

// Função para ler produtos
function lerProdutos() {
    try {
        if (fs.existsSync(CONFIG.arquivoProdutos)) {
            const dados = fs.readFileSync(CONFIG.arquivoProdutos, 'utf8');
            return JSON.parse(dados);
        }
        return [];
    } catch (error) {
        console.log('❌ Erro ao ler produtos:', error.message);
        return [];
    }
}

// Função para salvar produtos
function salvarProdutos(produtos) {
    try {
        const dir = path.dirname(CONFIG.arquivoProdutos);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(CONFIG.arquivoProdutos, JSON.stringify(produtos, null, 2));
        return true;
    } catch (error) {
        console.log('❌ Erro ao salvar produtos:', error.message);
        return false;
    }
}

// Função para calcular dias restantes
function calcularDiasRestantes(dataValidade) {
    const hoje = new Date();
    const validade = new Date(dataValidade);
    const diferenca = validade - hoje;
    return Math.ceil(diferenca / (1000 * 60 * 60 * 24));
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
                resolve({ sucesso, resposta: data });
            });
        }).on('error', () => {
            resolve({ sucesso: false, resposta: 'Erro de conexão' });
        });
    });
}

// Função para verificar validades
function verificarValidades() {
    console.log(`🔍 Verificando validades... [${new Date().toLocaleString('pt-BR')}]`);
    
    const produtos = lerProdutos();
    const produtosVencendo = [];
    
    produtos.forEach(produto => {
        const diasRestantes = calcularDiasRestantes(produto.dataValidade);
        
        // Produtos que vencem em 30 dias ou menos
        if (diasRestantes <= 30 && diasRestantes >= 0) {
            let urgencia = 'baixa';
            if (diasRestantes <= 7) urgencia = 'alta';
            else if (diasRestantes <= 15) urgencia = 'media';
            
            produtosVencendo.push({
                ...produto,
                diasRestantes,
                urgencia,
                dataVencimento: new Date(produto.dataValidade).toLocaleDateString('pt-BR')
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

// Função principal de processamento
async function processarNotificacoes() {
    const produtosVencendo = verificarValidades();
    
    if (produtosVencendo.length === 0) {
        console.log('✅ Nenhum produto necessita notificação no momento');
        return;
    }
    
    console.log('📱 Enviando notificações...');
    
    const produtos = lerProdutos();
    let notificacoesEnviadas = 0;
    
    for (const produto of produtosVencendo) {
        // Verificar se já foi notificado recentemente
        if (produto.notificado) {
            console.log(`⏭️ ${produto.nome} - já notificado`);
            continue;
        }
        
        const mensagem = gerarMensagem(produto);
        const resultado = await enviarWhatsApp(mensagem);
        
        if (resultado.sucesso) {
            console.log(`✅ ${produto.nome} - notificação enviada`);
            
            // Marcar como notificado
            const indice = produtos.findIndex(p => p.id === produto.id);
            if (indice !== -1) {
                produtos[indice].notificado = true;
                produtos[indice].dataNotificacao = new Date().toISOString();
            }
            
            notificacoesEnviadas++;
        } else {
            console.log(`❌ ${produto.nome} - erro: ${resultado.resposta}`);
        }
        
        // Pausa entre mensagens para não sobrecarregar a API
        await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    // Salvar alterações
    if (notificacoesEnviadas > 0) {
        salvarProdutos(produtos);
        console.log(`🎉 Total de ${notificacoesEnviadas} notificações enviadas!`);
    }
}

// Função para teste manual
async function testeManual() {
    console.log('🧪 EXECUTANDO TESTE MANUAL...\n');
    
    // Mostrar configuração atual
    const destinatario = CONFIG.tipo === 'grupo' ? 'GRUPO' : 'NÚMERO INDIVIDUAL';
    const emoji = CONFIG.tipo === 'grupo' ? '👥' : '👤';
    
    console.log('📋 CONFIGURAÇÃO ATUAL:');
    console.log(`   ${emoji} Tipo: ${destinatario}`);
    console.log(`   📱 ${CONFIG.tipo === 'grupo' ? 'Group ID' : 'Telefone'}: ${CONFIG.telefone}`);
    console.log(`   🔑 API Key: ${CONFIG.apiKey}\n`);
    
    // Teste 1: Verificar API
    console.log('1️⃣ Testando API de validades...');
    const produtos = verificarValidades();
    
    // Teste 2: Enviar mensagem de teste
    console.log(`2️⃣ Testando envio WhatsApp para ${destinatario}...`);
    const mensagemTeste = `🧪 TESTE MANUAL ${destinatario}\n\nSistema de controle de validades funcionando!\n\n${emoji} Configurado para: ${destinatario}\n📱 Destinatário: ${CONFIG.telefone}\n\nTeste realizado em ${new Date().toLocaleString('pt-BR')}`;
    
    const resultado = await enviarWhatsApp(mensagemTeste);
    
    if (resultado.sucesso) {
        console.log('✅ Teste concluído! Verifique seu WhatsApp!');
        console.log(`📱 Mensagem enviada para: ${CONFIG.tipo === 'grupo' ? 'grupo' : 'número individual'}`);
    } else {
        console.log('❌ Erro no teste:', resultado.resposta);
        console.log('💡 Use CONFIGURAR-GRUPO.bat para alterar configurações');
    }
    
    // Teste 3: Processar notificações reais
    if (produtos.length > 0) {
        console.log('3️⃣ Processando notificações reais...');
        await processarNotificacoes();
    }
}

// Função para executar automaticamente
function iniciarAutomatizacao() {
    console.log('🤖 Iniciando automatização...');
    console.log(`⏰ Intervalo: a cada ${CONFIG.intervaloPadrao / (1000 * 60 * 60)} horas`);
    
    // Executar imediatamente
    processarNotificacoes();
    
    // Executar periodicamente
    setInterval(processarNotificacoes, CONFIG.intervaloPadrao);
    
    console.log('✅ Automatização ativa! Pressione Ctrl+C para parar.');
}

// Verificar argumentos da linha de comando
const args = process.argv.slice(2);

if (args.includes('--teste')) {
    testeManual();
} else if (args.includes('--automatico')) {
    iniciarAutomatizacao();
} else {
    console.log('📋 USO:');
    console.log('  node automatizador.js --teste      # Executar teste manual');
    console.log('  node automatizador.js --automatico # Iniciar automatização');
    console.log('\n🚀 Executando teste por padrão...\n');
    testeManual();
} 