"""
Сервис для работы с официальным OpenAI API (Chat Completions).
https://platform.openai.com/docs/guides/text-generation
"""
import base64
import json
import re
import time
import logging
from typing import Any, Optional

from openai import OpenAI

from backend.config import settings
from backend.models.schemas import CompetitorAnalysis, DesignScore, ImageAnalysis

# Логгер для сервиса
logger = logging.getLogger("competitor_monitor.openai")


class OpenAIService:
    """Сервис для анализа через OpenAI API"""
    
    def __init__(self):
        logger.info("=" * 50)
        logger.info("Инициализация OpenAI сервиса")
        logger.info("  Endpoint: api.openai.com (официальный API)")
        logger.info(f"  Модель текста: {settings.openai_model}")
        logger.info(f"  Модель vision: {settings.openai_vision_model}")
        key = settings.openai_api_key
        logger.info(f"  API ключ: {'*' * 10}...{key[-4:] if key else 'НЕ ЗАДАН'}")
        
        self.client = OpenAI(api_key=key or None)
        self.model = settings.openai_model
        self.vision_model = settings.openai_vision_model
        
        logger.info("OpenAI сервис инициализирован успешно ✓")
        logger.info("=" * 50)
    
    def _parse_json_response(self, content: str) -> dict:
        """Извлечь JSON из ответа модели"""
        logger.debug(f"Парсинг JSON ответа, длина: {len(content)} символов")
        
        # Пробуем найти JSON в markdown блоке
        json_match = re.search(r'```(?:json)?\s*([\s\S]*?)\s*```', content)
        if json_match:
            content = json_match.group(1)
            logger.debug("JSON найден в markdown блоке")
        
        # Пробуем найти JSON объект
        json_match = re.search(r'\{[\s\S]*\}', content)
        if json_match:
            content = json_match.group(0)
            logger.debug("JSON объект извлечён")
        
        try:
            result = json.loads(content)
            logger.debug(f"JSON успешно распарсен, ключей: {len(result)}")
            return result
        except json.JSONDecodeError as e:
            logger.warning(f"Ошибка парсинга JSON: {e}")
            logger.debug(f"Проблемный контент: {content[:200]}...")
            return {}

    @staticmethod
    def _coerce_design_score(raw: Any) -> Optional[DesignScore]:
        """Разбор поля design_score из ответа модели (объект или устаревшие форматы)."""
        if raw is None:
            return None
        if isinstance(raw, dict):
            s = raw.get("score")
            if s is None:
                return None
            try:
                score = int(s)
            except (TypeError, ValueError):
                return None
            score = max(0, min(10, score))
            desc = raw.get("description")
            description = str(desc).strip() if desc is not None else ""
            return DesignScore(score=score, description=description)
        if isinstance(raw, (int, float)):
            score = max(0, min(10, int(raw)))
            return DesignScore(score=score, description="")
        return None

    @staticmethod
    def _coerce_str_list(raw: Any) -> list[str]:
        """Список непустых строк из ответа модели."""
        if not isinstance(raw, list):
            return []
        out: list[str] = []
        for x in raw:
            if x is None:
                continue
            s = str(x).strip()
            if s:
                out.append(s)
        return out

    async def analyze_text(self, text: str) -> CompetitorAnalysis:
        """Анализ текста конкурента"""
        logger.info("=" * 50)
        logger.info("📝 АНАЛИЗ ТЕКСТА КОНКУРЕНТА")
        logger.info(f"  Длина текста: {len(text)} символов")
        logger.info(f"  Превью: {text[:100]}...")
        logger.info(f"  Модель: {self.model}")
        
        system_prompt = """Ты — эксперт по конкурентному анализу. Проанализируй предоставленный текст конкурента и верни структурированный JSON-ответ.

Формат ответа (строго JSON):
{
    "strengths": ["сильная сторона 1", "сильная сторона 2", ...],
    "weaknesses": ["слабая сторона 1", "слабая сторона 2", ...],
    "unique_offers": ["уникальное предложение 1", "уникальное предложение 2", ...],
    "content_tone": ["характер тона (экспертный, бытовой, технический, эмоциональный)", "на что делается упор: здоровье, защита техники, экономия, экологичность", "какие страхи/боли поднимаются: мутная вода, накипь, поломка техники и т.д."],
    "animation_potential": {
        "score": 0,
        "description": "краткое обоснование оценки 0–10: насколько текст легко адаптировать в анимационный ролик, яркие образы, шаги, истории клиентов"
    },
    "recommendations": ["рекомендация 1", "рекомендация 2", ...],
    "summary": "Краткое резюме анализа"
}

Важно:
- content_tone: ровно 3 строки на русском: (1) характер тона; (2) на что упор — здоровье, защита техники, экономия, экологичность и т.п.; (3) какие страхи/боли поднимаются
- animation_potential обязателен: score целое 0–10, description — 1–3 предложения
- Массивы strengths, weaknesses, unique_offers, recommendations — по 3–5 пунктов
- Пиши на русском языке
- Будь конкретен и практичен в рекомендациях"""

        start_time = time.time()
        logger.info("  Отправка запроса к API...")
        
        try:
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": f"Проанализируй текст конкурента:\n\n{text}"}
                ],
                temperature=0.7,
                max_tokens=2500
            )
            
            elapsed = time.time() - start_time
            logger.info(f"  ✓ Ответ получен за {elapsed:.2f} сек")
            
            content = response.choices[0].message.content
            logger.info(f"  Длина ответа: {len(content)} символов")
            logger.debug(f"  Использовано токенов: {response.usage.total_tokens if response.usage else 'N/A'}")
            
            data = self._parse_json_response(content)
            
            result = CompetitorAnalysis(
                strengths=self._coerce_str_list(data.get("strengths")),
                weaknesses=self._coerce_str_list(data.get("weaknesses")),
                unique_offers=self._coerce_str_list(data.get("unique_offers")),
                recommendations=self._coerce_str_list(data.get("recommendations")),
                summary=str(data.get("summary", "") or "").strip(),
                content_tone=self._coerce_str_list(data.get("content_tone")),
                animation_potential=self._coerce_design_score(data.get("animation_potential")),
            )
            
            logger.info(f"  Результат: {len(result.strengths)} сильных, {len(result.weaknesses)} слабых сторон")
            logger.info("=" * 50)
            
            return result
            
        except Exception as e:
            elapsed = time.time() - start_time
            logger.error(f"  ✗ Ошибка API за {elapsed:.2f} сек: {e}")
            logger.error("=" * 50)
            raise
    
    async def analyze_image(self, image_base64: str, mime_type: str = "image/jpeg") -> ImageAnalysis:
        """Анализ изображения (баннер, сайт, упаковка)"""
        logger.info("=" * 50)
        logger.info("🖼️ АНАЛИЗ ИЗОБРАЖЕНИЯ")
        logger.info(f"  Размер base64: {len(image_base64)} символов")
        logger.info(f"  MIME тип: {mime_type}")
        logger.info(f"  Модель: {self.vision_model}")
        
        system_prompt = """Ты — эксперт по визуальному маркетингу и дизайну. Проанализируй изображение конкурента (баннер, сайт, упаковка товара и т.д.) и верни структурированный JSON-ответ.

Формат ответа (строго JSON):
{
    "description": "Детальное описание того, что изображено",
    "marketing_insights": ["инсайт 1", "инсайт 2", ...],
    "color_palette": "Насколько палитра ассоциируется с чистой водой, безопасностью и современностью",
    "visual_style_score": 7,
    "visual_style_analysis": "Анализ визуального стиля конкурента",
    "animation_potential": {
        "score": 0,
        "description": "Оценка от 0 до 10: насколько сцену с этого изображения можно легко развернуть в анимационный ролик (есть ли понятный герой, проблема, действие)"
    },
    "recommendations": ["рекомендация 1", "рекомендация 2", ...]
}

Важно:
- visual_style_score от 0 до 10
- color_palette — одна связная строка на русском про ассоциации палитры с чистой водой, безопасностью, современностью
- animation_potential обязателен: score 0–10, description — насколько сцену можно развернуть в анимационный ролик (герой, проблема, действие)
- Каждый массив должен содержать 3-5 пунктов
- Пиши на русском языке
- Оценивай: цветовую палитру, типографику, композицию, UX/UI элементы"""

        start_time = time.time()
        logger.info("  Отправка запроса к Vision API...")
        
        try:
            response = self.client.chat.completions.create(
                model=self.vision_model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "text",
                                "text": "Проанализируй это изображение конкурента с точки зрения маркетинга и дизайна:"
                            },
                            {
                                "type": "image_url",
                                "image_url": {
                                    "url": f"data:{mime_type};base64,{image_base64}"
                                }
                            }
                        ]
                    }
                ],
                temperature=0.7,
                max_tokens=2200
            )
            
            elapsed = time.time() - start_time
            logger.info(f"  ✓ Ответ получен за {elapsed:.2f} сек")
            
            content = response.choices[0].message.content
            logger.info(f"  Длина ответа: {len(content)} символов")
            
            data = self._parse_json_response(content)
            
            vs = data.get("visual_style_score", 5)
            try:
                visual_style_score = max(0, min(10, int(vs)))
            except (TypeError, ValueError):
                visual_style_score = 5

            result = ImageAnalysis(
                description=str(data.get("description", "") or "").strip(),
                marketing_insights=self._coerce_str_list(data.get("marketing_insights")),
                color_palette=str(data.get("color_palette", "") or "").strip(),
                visual_style_score=visual_style_score,
                visual_style_analysis=str(data.get("visual_style_analysis", "") or "").strip(),
                animation_potential=self._coerce_design_score(data.get("animation_potential")),
                recommendations=self._coerce_str_list(data.get("recommendations")),
            )
            
            logger.info(f"  Результат: оценка стиля {result.visual_style_score}/10")
            logger.info(f"  Инсайтов: {len(result.marketing_insights)}, рекомендаций: {len(result.recommendations)}")
            logger.info("=" * 50)
            
            return result
            
        except Exception as e:
            elapsed = time.time() - start_time
            logger.error(f"  ✗ Ошибка Vision API за {elapsed:.2f} сек: {e}")
            logger.error("=" * 50)
            raise
    
    async def analyze_parsed_content(
        self, 
        title: Optional[str], 
        h1: Optional[str], 
        paragraph: Optional[str]
    ) -> CompetitorAnalysis:
        """Анализ распарсенного контента сайта"""
        logger.info("📄 Анализ распарсенного контента")
        logger.info(f"  Title: {title[:50] if title else 'N/A'}...")
        logger.info(f"  H1: {h1[:50] if h1 else 'N/A'}...")
        logger.info(f"  Абзац: {paragraph[:50] if paragraph else 'N/A'}...")
        
        content_parts = []
        if title:
            content_parts.append(f"Заголовок страницы (title): {title}")
        if h1:
            content_parts.append(f"Главный заголовок (H1): {h1}")
        if paragraph:
            content_parts.append(f"Первый абзац: {paragraph}")
        
        combined_text = "\n\n".join(content_parts)
        
        if not combined_text.strip():
            logger.warning("  ⚠ Контент пустой, возвращаем пустой анализ")
            return CompetitorAnalysis(
                summary="Не удалось извлечь контент для анализа"
            )
        
        return await self.analyze_text(combined_text)
    
    async def analyze_website_screenshot(
        self,
        screenshot_base64: str,
        url: str,
        title: Optional[str] = None,
        h1: Optional[str] = None,
        first_paragraph: Optional[str] = None
    ) -> CompetitorAnalysis:
        """Комплексный анализ сайта конкурента по скриншоту"""
        logger.info("=" * 50)
        logger.info("🌐 КОМПЛЕКСНЫЙ АНАЛИЗ САЙТА")
        logger.info(f"  URL: {url}")
        logger.info(f"  Title: {title[:50] if title else 'N/A'}...")
        logger.info(f"  H1: {h1[:50] if h1 else 'N/A'}...")
        logger.info(f"  Размер скриншота: {len(screenshot_base64)} символов base64")
        logger.info(f"  Модель: {self.vision_model}")
        
        # Формируем контекст из извлечённых данных
        context_parts = [f"URL сайта: {url}"]
        if title:
            context_parts.append(f"Title страницы: {title}")
        if h1:
            context_parts.append(f"Главный заголовок (H1): {h1}")
        if first_paragraph:
            context_parts.append(f"Текст на странице: {first_paragraph[:300]}")
        
        context = "\n".join(context_parts)
        logger.debug(f"  Контекст:\n{context}")
        
        system_prompt = """Ты — эксперт по конкурентному анализу и UX/UI дизайну. Проанализируй скриншот сайта конкурента и верни структурированный JSON-ответ.

Формат ответа (строго JSON):
{
    "strengths": ["сильная сторона 1", "сильная сторона 2", ...],
    "weaknesses": ["слабая сторона 1", "слабая сторона 2", ...],
    "unique_offers": ["уникальное предложение/фича 1", "уникальное предложение/фича 2", ...],
    "bonuses": [ "бесплатный анализ воды", "бесплатный монтаж", "рассрочка", "акции/скидки", "другое" ],
    "trust_and_expertise": "Как сайт показывает опыт, сертификаты, партнёров, кейсы",
    "design_score": {
        "score": 0,
        "description": "краткое обоснование: целое score от 0 до 10 — интегральная оценка дизайна (палитра, типографика, композиция, понятность оффера, CTA, формы)"
    },
    "recommendations": ["рекомендация 1", "рекомендация 2", ...],
    "summary": "Комплексное резюме анализа сайта конкурента"
}

При анализе обращай внимание на:
- Дизайн и визуальный стиль (цвета, шрифты, композиция)
- UX/UI: навигация, расположение элементов, CTA кнопки
- Контент: заголовки, тексты, призывы к действию
- Уникальные торговые предложения (УТП)
- Целевая аудитория (на кого ориентирован сайт)
- Технологичность и современность дизайна

Важно:
- bonuses: массив найденных на скриншоте выгод (бесплатный анализ воды, монтаж, рассрочка, акции и т.д.); если ничего нет — один пункт «не обнаружено» или пустой массив
- trust_and_expertise: одна строка — как сайт показывает опыт, сертификаты, партнёров, кейсы
- design_score обязателен: score 0–10, description — 1–3 предложения с обоснованием
- Каждый массив strengths, weaknesses, unique_offers, recommendations — 4–6 пунктов
- Пиши на русском языке
- Будь конкретен и практичен
- Давай actionable рекомендации"""

        start_time = time.time()
        logger.info("  Отправка скриншота в Vision API...")
        
        try:
            response = self.client.chat.completions.create(
                model=self.vision_model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "text",
                                "text": f"Проведи комплексный конкурентный анализ этого сайта:\n\n{context}"
                            },
                            {
                                "type": "image_url",
                                "image_url": {
                                    "url": f"data:image/jpeg;base64,{screenshot_base64}"
                                }
                            }
                        ]
                    }
                ],
                temperature=0.7,
                max_tokens=3000
            )
            
            elapsed = time.time() - start_time
            logger.info(f"  ✓ Ответ получен за {elapsed:.2f} сек")
            
            content = response.choices[0].message.content
            logger.info(f"  Длина ответа: {len(content)} символов")
            
            data = self._parse_json_response(content)
            
            design_score = self._coerce_design_score(data.get("design_score"))
            result = CompetitorAnalysis(
                strengths=self._coerce_str_list(data.get("strengths")),
                weaknesses=self._coerce_str_list(data.get("weaknesses")),
                unique_offers=self._coerce_str_list(data.get("unique_offers")),
                recommendations=self._coerce_str_list(data.get("recommendations")),
                summary=str(data.get("summary", "") or "").strip(),
                bonuses=self._coerce_str_list(data.get("bonuses")),
                trust_and_expertise=str(data.get("trust_and_expertise", "") or "").strip(),
                design_score=design_score,
            )
            
            logger.info(f"  Результат:")
            logger.info(f"    - Сильных сторон: {len(result.strengths)}")
            logger.info(f"    - Слабых сторон: {len(result.weaknesses)}")
            logger.info(f"    - УТП: {len(result.unique_offers)}")
            logger.info(f"    - Рекомендаций: {len(result.recommendations)}")
            if result.design_score:
                logger.info(f"    - Оценка дизайна: {result.design_score.score}/10")
            logger.info(f"  Резюме: {result.summary[:100]}...")
            logger.info("=" * 50)
            
            return result
            
        except Exception as e:
            elapsed = time.time() - start_time
            logger.error(f"  ✗ Ошибка Vision API за {elapsed:.2f} сек: {e}")
            logger.error("=" * 50)
            raise


# Глобальный экземпляр
logger.info("Создание глобального экземпляра OpenAI сервиса...")
openai_service = OpenAIService()
