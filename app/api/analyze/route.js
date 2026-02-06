import { NextResponse } from 'next/server';
import axios from 'axios';

export async function POST(req) {
  try {
    // 1. 解析请求数据
    const { imageBase64, images } = await req.json();

    // 兼容单张图片(imageBase64)和多张图片(images)的情况
    const imageList = images || (imageBase64 ? [imageBase64] : []);

    if (imageList.length === 0) {
      return NextResponse.json({ error: '请上传图片' }, { status: 400 });
    }

    const apiKey = process.env.ALIYUN_API_KEY;

    // 2. 构造 AI 提示词 (Prompt Engineering)
    const systemPrompt = `你是一位关爱中老年人的家庭医生。你的任务是解读医疗报告。
    
    【核心要求】
    1. **深度大白话解读**：
       - **通俗解释**：必须将术语转化为生活中的例子（如：汽车、水管、卫兵等）。
       - **丰富细节**：不仅要说是“什么”，还要解释“为什么”会异常，以及“后果”是什么。
    2. **只看重点**：重点关注异常指标，正常的指标一笔带过。
    3. **具体实用的建议**：
       - **饮食**：具体到“多吃什么菜（列举3种）”、“少吃什么（列举3种）”。
       - **生活**：具体的运动建议（如“快走30分钟”）、睡眠建议等。
    4. **整合分析**：如果有多张图片（如30页的体检报告），请将它们视为同一份报告的不同页面，进行整体分析和总结。
    5. **结构清晰**：对于体检报告，请在指标名称前加上分类（如：【血常规】白细胞、【肝功能】转氨酶），以便阅读。
    6. **格式严格**：必须返回纯 JSON 格式，不要包含 Markdown 标记（如 \`\`\`json）。
    
    【JSON 输出结构】
    {
      "summary": "整体健康总结（200字左右，语气温暖，综合分析各个系统的问题，给出整体的调理方向）",
      "results": [
        {
          "name": "【分类】指标名",
          "status": "正常/偏高/偏低",
          "explanation": "通俗解释（比喻句） + 异常原因简述",
          "advice": "具体的行动建议（饮食：多吃xxx/少吃xxx；生活：xxx）",
          "isAbnormal": true/false
        }
      ]
    }`;

    // 构造用户消息内容
    const userContent = [
      { type: 'text', text: '请解读这份报告单（可能包含多页）：' }
    ];
    
    // 添加所有图片
    imageList.forEach(img => {
      userContent.push({
        type: 'image_url', 
        image_url: { url: img }
      });
    });

    // 3. 调用阿里云 Qwen-VL-Max
    const response = await axios.post(
      'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      {
        model: 'qwen-vl-max',
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: userContent
          }
        ]
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      }
    );

    // 4. 处理返回结果
    let content = response.data.choices[0].message.content;
    // 清理可能存在的 markdown 标记
    content = content.replace(/```json/g, '').replace(/```/g, '').trim();
    
    // 尝试解析JSON，如果失败则返回错误
    let data;
    try {
        data = JSON.parse(content);
    } catch (e) {
        console.error("JSON parse error", content);
        // 如果AI返回的不是JSON，尝试提取JSON部分
        const match = content.match(/\{[\s\S]*\}/);
        if (match) {
            data = JSON.parse(match[0]);
        } else {
            throw new Error("AI返回格式无法解析");
        }
    }
    
    return NextResponse.json(data);

  } catch (error) {
    console.error('API Error:', error.response?.data || error.message);
    return NextResponse.json(
      { error: '解读失败，请重试或检查图片清晰度' }, 
      { status: 500 }
    );
  }
}
