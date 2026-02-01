/**
 * 实体识别模块
 * 负责识别查询中的命名实体（人名、地名、组织名、日期、时间等）
 */

import type { RecognizedEntity, EntityType } from './types';
import { DEFAULT_ENTITY_WEIGHTS } from './types';

/**
 * 实体识别模块类
 */
export class EntityRecognitionModule {
  private entityWeights: typeof DEFAULT_ENTITY_WEIGHTS;
  private initialized: boolean = false;

  constructor() {
    this.entityWeights = { ...DEFAULT_ENTITY_WEIGHTS };
  }

  /**
   * 初始化模块
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
  }

  /**
   * 识别实体
   */
  async recognize(query: string): Promise<RecognizedEntity[]> {
    await this.initialize();

    const entities: RecognizedEntity[] = [];

    // 1. 识别日期
    entities.push(...this.recognizeDates(query));

    // 2. 识别时间
    entities.push(...this.recognizeTimes(query));

    // 3. 识别数字
    entities.push(...this.recognizeNumbers(query));

    // 4. 识别专业术语
    entities.push(...this.recognizeTerms(query));

    // 5. 识别人名（简单规则）
    entities.push(...this.recognizePersons(query));

    // 6. 识别地名（简单规则）
    entities.push(...this.recognizeLocations(query));

    // 7. 识别组织名（简单规则）
    entities.push(...this.recognizeOrganizations(query));

    // 计算权重
    return entities.map(entity => ({
      ...entity,
      weight: this.calculateWeight(entity),
    }));
  }

  /**
   * 识别日期
   */
  private recognizeDates(text: string): RecognizedEntity[] {
    const entities: RecognizedEntity[] = [];
    
    // 匹配各种日期格式
    const patterns = [
      /\d{4}[-年]\d{1,2}[-月]\d{1,2}[日号]?/g,  // 2024-01-01, 2024年1月1日
      /\d{1,2}\/\d{1,2}\/\d{4}/g,               // 01/01/2024
      /\d{4}\.\d{1,2}\.\d{1,2}/g,               // 2024.01.01
      /(今天|明天|昨天|前天|后天)/g,              // 相对日期
      /(上周|本周|下周|上月|本月|下月|去年|今年|明年)/g,
    ];

    patterns.forEach(pattern => {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        entities.push({
          text: match[0],
          type: 'date',
          position: [match.index, match.index + match[0].length],
          weight: 1.0,
          confidence: 0.95,
        });
      }
    });

    return entities;
  }

  /**
   * 识别时间
   */
  private recognizeTimes(text: string): RecognizedEntity[] {
    const entities: RecognizedEntity[] = [];
    
    const patterns = [
      /\d{1,2}:\d{2}(:\d{2})?/g,                // 14:30, 14:30:00
      /\d{1,2}点\d{0,2}分?/g,                   // 14点30分, 14点
      /(上午|下午|晚上|凌晨|早上)\d{1,2}点/g,    // 下午2点
      /(早上|上午|中午|下午|晚上|深夜)/g,        // 时间段
    ];

    patterns.forEach(pattern => {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        entities.push({
          text: match[0],
          type: 'time',
          position: [match.index, match.index + match[0].length],
          weight: 1.0,
          confidence: 0.9,
        });
      }
    });

    return entities;
  }

  /**
   * 识别数字
   */
  private recognizeNumbers(text: string): RecognizedEntity[] {
    const entities: RecognizedEntity[] = [];
    
    const patterns = [
      /\d+\.?\d*[万亿千百十]?/g,                // 数字：100, 1.5万
      /[一二三四五六七八九十百千万亿]+/g,        // 中文数字
      /\d+%/g,                                  // 百分比
      /\$\d+\.?\d*/g,                           // 金额
      /\d+[kKmMbB]/g,                           // 1k, 1M, 1B
    ];

    patterns.forEach(pattern => {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        // 排除纯标点
        if (!/^\d/.test(match[0]) && !/[一二三四五六七八九十]/.test(match[0])) {
          continue;
        }
        
        entities.push({
          text: match[0],
          type: 'number',
          position: [match.index, match.index + match[0].length],
          weight: 1.0,
          confidence: 0.85,
        });
      }
    });

    return entities;
  }

  /**
   * 识别专业术语
   */
  private recognizeTerms(text: string): RecognizedEntity[] {
    const entities: RecognizedEntity[] = [];
    
    // 常见技术术语
    const terms = [
      'API', 'SDK', 'HTTP', 'HTTPS', 'REST', 'GraphQL', 'SQL', 'NoSQL',
      'AI', 'ML', 'NLP', 'LLM', 'GPT', 'BERT', 'Transformer',
      'Docker', 'Kubernetes', 'K8s', 'CI/CD', 'DevOps',
      'React', 'Vue', 'Angular', 'Node.js', 'TypeScript', 'JavaScript',
      'Python', 'Java', 'Go', 'Rust', 'C++',
      'MongoDB', 'PostgreSQL', 'MySQL', 'Redis', 'Elasticsearch',
      'AWS', 'Azure', 'GCP', 'Alibaba Cloud',
      '向量', '嵌入', '检索', '语义', '知识库', '知识图谱',
      '机器学习', '深度学习', '神经网络', '自然语言处理',
      '数据库', '缓存', '消息队列', '微服务', '容器化',
    ];

    const lowerText = text.toLowerCase();
    
    terms.forEach(term => {
      const lowerTerm = term.toLowerCase();
      let index = lowerText.indexOf(lowerTerm);
      
      while (index !== -1) {
        entities.push({
          text: text.substring(index, index + term.length),
          type: 'term',
          position: [index, index + term.length],
          weight: 1.0,
          confidence: 0.9,
        });
        
        index = lowerText.indexOf(lowerTerm, index + 1);
      }
    });

    return entities;
  }

  /**
   * 识别人名（简单规则）
   */
  private recognizePersons(text: string): RecognizedEntity[] {
    const entities: RecognizedEntity[] = [];
    
    // 中文人名模式：姓+名（2-4个字）
    const chineseNamePattern = /[赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏水窦章云苏潘葛奚范彭郎鲁韦昌马苗凤花方俞任袁柳酆鲍史唐费廉岑薛雷贺倪汤滕殷罗毕郝邬安常乐于时傅皮卞齐康伍余元卜顾孟平黄和穆萧尹姚邵湛汪祁毛禹狄米贝明臧计伏成戴谈宋茅庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄危江童颜郭梅盛林刁钟徐邱骆高夏蔡田樊胡凌霍虞万支柯昝管卢莫经房裘缪干解应宗丁宣贲邓郁单杭洪包诸左石崔吉钮龚程嵇邢滑裴陆荣翁荀羊於惠甄曲家封芮羿储靳汲邴糜松井段富巫乌焦巴弓牧隗山谷车侯宓蓬全郗班仰秋仲伊宫宁仇栾暴甘钭厉戎祖武符刘景詹束龙叶幸司韶郜黎蓟薄印宿白怀蒲邰从鄂索咸籍赖卓蔺屠蒙池乔阴鬱胥能苍双闻莘党翟谭贡劳逄姬申扶堵冉宰郦雍却璩桑桂濮牛寿通边扈燕冀郏浦尚农温别庄晏柴瞿阎充慕连茹习宦艾鱼容向古易慎戈廖庾终暨居衡步都耿满弘匡国文寇广禄阙东欧殳沃利蔚越夔隆师巩厍聂晁勾敖融冷訾辛阚那简饶空曾毋沙乜养鞠须丰巢关蒯相查后荆红游竺权逯盖益桓公][一-龥]{1,3}/g;
    
    let match;
    while ((match = chineseNamePattern.exec(text)) !== null) {
      // 简单验证：长度在2-4之间
      if (match[0].length >= 2 && match[0].length <= 4) {
        entities.push({
          text: match[0],
          type: 'person',
          position: [match.index, match.index + match[0].length],
          weight: 1.0,
          confidence: 0.6, // 较低置信度，因为规则简单
        });
      }
    }

    // 英文人名模式：首字母大写的连续单词
    const englishNamePattern = /\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/g;
    while ((match = englishNamePattern.exec(text)) !== null) {
      entities.push({
        text: match[0],
        type: 'person',
        position: [match.index, match.index + match[0].length],
        weight: 1.0,
        confidence: 0.7,
      });
    }

    return entities;
  }

  /**
   * 识别地名（简单规则）
   */
  private recognizeLocations(text: string): RecognizedEntity[] {
    const entities: RecognizedEntity[] = [];
    
    // 常见地名
    const locations = [
      '北京', '上海', '广州', '深圳', '杭州', '成都', '重庆', '武汉', '西安', '南京',
      '天津', '苏州', '郑州', '长沙', '沈阳', '青岛', '宁波', '东莞', '无锡', '佛山',
      '中国', '美国', '日本', '英国', '法国', '德国', '加拿大', '澳大利亚', '韩国',
      'China', 'USA', 'America', 'Japan', 'UK', 'France', 'Germany', 'Canada',
      'Beijing', 'Shanghai', 'Guangzhou', 'Shenzhen', 'Hangzhou',
    ];

    locations.forEach(location => {
      let index = text.indexOf(location);
      while (index !== -1) {
        entities.push({
          text: location,
          type: 'location',
          position: [index, index + location.length],
          weight: 1.0,
          confidence: 0.85,
        });
        index = text.indexOf(location, index + 1);
      }
    });

    // 地名后缀模式
    const suffixPattern = /[一-龥]{2,}(省|市|区|县|镇|村|街道|路|大道|广场)/g;
    let match;
    while ((match = suffixPattern.exec(text)) !== null) {
      entities.push({
        text: match[0],
        type: 'location',
        position: [match.index, match.index + match[0].length],
        weight: 1.0,
        confidence: 0.8,
      });
    }

    return entities;
  }

  /**
   * 识别组织名（简单规则）
   */
  private recognizeOrganizations(text: string): RecognizedEntity[] {
    const entities: RecognizedEntity[] = [];
    
    // 常见公司/组织
    const organizations = [
      '阿里巴巴', '腾讯', '百度', '字节跳动', '华为', '小米', '京东', '美团',
      'Google', 'Microsoft', 'Apple', 'Amazon', 'Facebook', 'Meta', 'Tesla',
      'OpenAI', 'Anthropic', 'DeepMind',
    ];

    organizations.forEach(org => {
      let index = text.indexOf(org);
      while (index !== -1) {
        entities.push({
          text: org,
          type: 'organization',
          position: [index, index + org.length],
          weight: 1.0,
          confidence: 0.9,
        });
        index = text.indexOf(org, index + 1);
      }
    });

    // 组织后缀模式
    const suffixPattern = /[一-龥]{2,}(公司|集团|企业|组织|机构|协会|学会|研究所|大学|学院|中心|部门)/g;
    let match;
    while ((match = suffixPattern.exec(text)) !== null) {
      entities.push({
        text: match[0],
        type: 'organization',
        position: [match.index, match.index + match[0].length],
        weight: 1.0,
        confidence: 0.75,
      });
    }

    return entities;
  }

  /**
   * 计算实体权重
   */
  private calculateWeight(entity: RecognizedEntity): number {
    const baseWeight = this.entityWeights[entity.type] || 1.0;
    return baseWeight * entity.confidence;
  }

  /**
   * 设置实体权重
   */
  setEntityWeights(weights: Partial<typeof DEFAULT_ENTITY_WEIGHTS>): void {
    this.entityWeights = { ...this.entityWeights, ...weights };
  }

  /**
   * 获取实体权重
   */
  getEntityWeights(): typeof DEFAULT_ENTITY_WEIGHTS {
    return { ...this.entityWeights };
  }
}

// 导出单例
let entityRecognitionModuleInstance: EntityRecognitionModule | null = null;

export function getEntityRecognitionModule(): EntityRecognitionModule {
  if (!entityRecognitionModuleInstance) {
    entityRecognitionModuleInstance = new EntityRecognitionModule();
  }
  return entityRecognitionModuleInstance;
}
