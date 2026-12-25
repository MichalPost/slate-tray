use reqwest::Client;
use std::sync::OnceLock;
use std::time::Duration;

/// 全局共享 reqwest 连接池客户端（启用 rustls-tls 与连接复用，消除每次检查更新重建 TLS 会话的开销）
pub fn shared_http_client() -> &'static Client {
    static CLIENT: OnceLock<Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        Client::builder()
            .user_agent("BG3ModManager/2.1 (+https://github.com/michalpost/bg3modmanager)")
            .pool_max_idle_per_host(8)
            .pool_idle_timeout(Duration::from_secs(60))
            .connect_timeout(Duration::from_secs(10))
            .timeout(Duration::from_secs(25))
            .build()
            .expect("初始化共享 reqwest rustls-tls 客户端失败")
    })
}
