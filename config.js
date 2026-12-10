// Configuração do You in Control App.
// Enquanto supabaseUrl estiver vazio, o app roda em MODO DEMONSTRAÇÃO (dados só no navegador).
// Onde achar: Supabase -> Project Settings -> API.
// A "anon public key" pode ficar aqui: ela é pública por natureza e as regras do banco (RLS) protegem os dados.
// NUNCA coloque aqui a "service_role key": ela fica só nos Secrets da função kiwify-webhook.
window.YIC_CONFIG = {
  supabaseUrl: "https://dbkmaczcfxkshbrzecag.supabase.co",       // ex.: "https://abcdefgh.supabase.co"
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRia21hY3pjZnhrc2hicnplY2FnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4ODA2NDIsImV4cCI6MjExMjQ1NjY0Mn0.QZhRNof77sRfe8sO_vojMnBzCdH3shdTvWaYy7gcp_g",   // ex.: "eyJhbGciOi..."
  checkoutUrl: "https://pay.kiwify.com.br/4bAZGAN",       // link do checkout da assinatura na Kiwify
  plano: "Plano Fundador",
  preco: "R$ 14,90 por mês"
};
