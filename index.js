import { getContext } from '../../../extensions.js';
import { eventSource, event_types, saveChatDebounced, getRequestHeaders } from '../../../../script.js';

// 메시지가 전송될 때 가로채는 훅
async function formatAttachedFiles(messageId) {
    const context = getContext();
    const chat = context.chat;
    const msg = chat[messageId];

    // 유저 메시지가 아니거나, 첨부 파일이 없으면 패스
    if (!msg || !msg.is_user || !msg.extra || !msg.extra.files || msg.extra.files.length === 0) {
        return;
    }

    let appendedText = "";
    let nonTextFiles = []; // 이미지 같은 비텍스트 파일 보존용
    let isModified = false;

    // 실리가 업로드해둔 파일 목록(msg.extra.files)을 가로채서 분석
    for (const file of msg.extra.files) {
        const ext = file.name.split('.').pop().toLowerCase();
        // 텍스트/코드 계열 확장자 목록
        const textExtensions = ['txt', 'json', 'jsonl', 'js', 'py', 'html', 'css', 'md', 'csv', 'yaml', 'yml', 'xml', 'log', 'charx', 'byaf', 'rpy'];


        if (textExtensions.includes(ext) || file.type?.includes('text') || file.type?.includes('application/json')) {
            try {
                // 핵심: 서버에 올라가 있는 텍스트 파일을 직접 다시 다운로드해서 읽어옵니다.
                const response = await fetch(file.url, {
                    method: 'GET',
                    headers: getRequestHeaders()
                });

                if (response.ok) {
                    const content = await response.text();

                    // 신의 포매팅: 파일명.확장자 + 코드블럭으로 예쁘게 포장
                    appendedText += `\n\n${file.name} :\n\`\`\`${ext}\n${content.trim()}\n\`\`\``;

                    // 파일 내용을 이미 채팅창에 예쁘게 박았으므로,
                    // 실리가 또 보내지 않도록 서버에서도 찌꺼기를 지워버립니다.
                    await fetch('/api/files/delete', {
                        method: 'POST',
                        headers: getRequestHeaders(),
                        body: JSON.stringify({ path: file.url })
                    });

                    isModified = true;
                } else {
                    // 실패하면 원본 유지
                    nonTextFiles.push(file);
                }
            } catch (e) {
                console.error("[File Format Wrapper] 파일 읽기 실패:", e);
                nonTextFiles.push(file);
            }
        } else {
            // 이미지 등 텍스트가 아닌 파일은 건드리지 않음
            nonTextFiles.push(file);
        }
    }

    // 포매팅된 텍스트가 있다면 메시지 본문(msg.mes)에 합치고 파일 리스트 청소
    if (isModified) {
        msg.mes += appendedText;
        msg.extra.files = nonTextFiles; // 텍스트 파일은 이제 배열에 없음!

        saveChatDebounced();
        console.log(`[File Format Wrapper] 텍스트 파일들을 예쁜 코드블럭으로 변환했습니다!`);
    }
}

// 실리태번 이벤트 리스너에 등록
eventSource.on(event_types.MESSAGE_SENT, formatAttachedFiles);

console.log("[File Format Wrapper] 코딩의 신이 재림했습니다. 파일 업로드를 방어합니다.");
