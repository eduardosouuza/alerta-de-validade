const fs = require('fs');
const path = require('path');
const readline = require('readline');

console.log('📱 CONFIGURADOR PARA GRUPO WHATSAPP');
console.log('==================================\n');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

// Arquivo de configuração
const configFile = path.join(__dirname, 'config-whatsapp.json');

function pergunta(texto) {
    return new Promise(resolve => {
        rl.question(texto, resolve);
    });
}

async function configurarGrupo() {
    console.log('🎯 Vamos configurar o sistema para seu grupo WhatsApp!\n');
    
    // Verificar se já tem configuração
    let config = {
        telefone: '555184512105',
        apiKey: '4852876',
        tipo: 'individual'
    };
    
    if (fs.existsSync(configFile)) {
        try {
            config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
            console.log('📋 Configuração atual:');
            console.log(`   Tipo: ${config.tipo}`);
            console.log(`   ${config.tipo === 'grupo' ? 'Grupo ID' : 'Telefone'}: ${config.telefone}`);
            console.log(`   API Key: ${config.apiKey}\n`);
        } catch (e) {
            console.log('⚠️  Erro ao ler configuração anterior\n');
        }
    }
    
    console.log('🔧 OPÇÕES:');
    console.log('1 - Configurar para GRUPO');
    console.log('2 - Configurar para NÚMERO INDIVIDUAL');
    console.log('3 - Testar configuração atual');
    console.log('4 - Sair\n');
    
    const opcao = await pergunta('Escolha uma opção (1-4): ');
    
    switch(opcao) {
        case '1':
            await configurarParaGrupo(config);
            break;
        case '2':
            await configurarParaIndividual(config);
            break;
        case '3':
            await testarConfiguracao(config);
            break;
        case '4':
            console.log('👋 Até logo!');
            break;
        default:
            console.log('❌ Opção inválida');
    }
    
    rl.close();
}

async function configurarParaGrupo(config) {
    console.log('\n📱 CONFIGURAÇÃO PARA GRUPO');
    console.log('=========================\n');
    
    console.log('📋 Para configurar o grupo, você precisa:');
    console.log('1. Adicionar +34 644 49 06 74 ao grupo');
    console.log('2. Enviar "I allow callmebot to send me messages" no grupo');
    console.log('3. Anotar o Group ID que o bot enviar\n');
    
    const groupId = await pergunta('Digite o Group ID (ex: 555184512105-1234567890@g.us): ');
    
    if (!groupId.includes('@g.us')) {
        console.log('⚠️  ATENÇÃO: Group ID deve terminar com @g.us');
        console.log('💡 Formato correto: 555184512105-1234567890@g.us\n');
    }
    
    const apiKey = await pergunta(`API Key [${config.apiKey}]: `) || config.apiKey;
    
    config.tipo = 'grupo';
    config.telefone = groupId;
    config.apiKey = apiKey;
    
    salvarConfiguracao(config);
    await testarConfiguracao(config);
}

async function configurarParaIndividual(config) {
    console.log('\n📱 CONFIGURAÇÃO INDIVIDUAL');
    console.log('==========================\n');
    
    const telefone = await pergunta(`Número WhatsApp [${config.telefone}]: `) || config.telefone;
    const apiKey = await pergunta(`API Key [${config.apiKey}]: `) || config.apiKey;
    
    config.tipo = 'individual';
    config.telefone = telefone;
    config.apiKey = apiKey;
    
    salvarConfiguracao(config);
    await testarConfiguracao(config);
}

function salvarConfiguracao(config) {
    try {
        fs.writeFileSync(configFile, JSON.stringify(config, null, 2));
        console.log('\n✅ Configuração salva com sucesso!');
        
        // Atualizar automatizador.js
        atualizarAutomatizador(config);
        
    } catch (error) {
        console.log('❌ Erro ao salvar configuração:', error.message);
    }
}

function atualizarAutomatizador(config) {
    try {
        const automatizadorFile = path.join(__dirname, 'automatizador.js');
        let conteudo = fs.readFileSync(automatizadorFile, 'utf8');
        
        // Atualizar configurações no automatizador
        conteudo = conteudo.replace(
            /telefone: '[^']*'/,
            `telefone: '${config.telefone}'`
        );
        conteudo = conteudo.replace(
            /apiKey: '[^']*'/,
            `apiKey: '${config.apiKey}'`
        );
        
        fs.writeFileSync(automatizadorFile, conteudo);
        console.log('✅ Automatizador atualizado!');
        
    } catch (error) {
        console.log('⚠️  Erro ao atualizar automatizador:', error.message);
    }
}

async function testarConfiguracao(config) {
    console.log('\n🧪 TESTANDO CONFIGURAÇÃO...');
    console.log('============================\n');
    
    const https = require('https');
    const destinatario = config.tipo === 'grupo' ? 'grupo' : 'número';
    const mensagem = `🧪 TESTE ${config.tipo.toUpperCase()}\n\nSistema configurado para ${destinatario}!\n\nTeste: ${new Date().toLocaleString('pt-BR')}`;
    
    const url = `https://api.callmebot.com/whatsapp.php?phone=${config.telefone}&text=${encodeURIComponent(mensagem)}&apikey=${config.apiKey}`;
    
    console.log(`📱 Enviando para: ${config.telefone}`);
    console.log(`🔑 API Key: ${config.apiKey}\n`);
    
    https.get(url, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
            console.log('📥 Resposta da API:', data);
            
            if (data.includes('Message queued')) {
                console.log('\n🎉 SUCESSO! Verifique seu WhatsApp!');
                console.log(`✅ Sistema configurado para ${config.tipo}`);
            } else {
                console.log('\n❌ Erro no envio');
                console.log('💡 Verifique o Group ID e API Key');
            }
        });
    }).on('error', (err) => {
        console.log('❌ Erro de conexão:', err.message);
    });
}

// Executar configurador
configurarGrupo().catch(console.error); 