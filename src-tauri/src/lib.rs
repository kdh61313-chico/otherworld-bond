// 이계연 PC 앱: 웹 게임(dist)을 바탕화면 앱 창으로 띄워요
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("이계연을 실행하지 못했어요");
}
