const JSRAG = require("./js-rag");

class RelatedQuestions {
   constructor() {
      this.ragPipeline = null;
      this.initialized = false;
   }

   async initialize() {
      if (this.initialized) return;

      try {
         // Use the existing JSRAG instance
         this.ragPipeline = new JSRAG();
         await this.ragPipeline.initialize();

         this.initialized = true;
         console.log("Related Questions service initialized successfully");
      } catch (error) {
         console.error("Failed to initialize Related Questions service:", error);
         throw error;
      }
   }

   /**
    * Search for related questions without the main query match
    */
   async getRelatedQuestions(query, topK = 10) {
      if (!this.initialized) await this.initialize();

      try {
         console.log("🔍 Searching for related questions...", {
            query: query,
            topK: topK,
         });

         // Use the existing RAG pipeline to search
         const searchResult = await this.ragPipeline.client.search(this.ragPipeline.collectionName, {
            vector: await this.ragPipeline.generateEmbedding(query),
            limit: 30, // Get many results first
            with_payload: true,
            with_vector: false,
         });

         console.log("📊 Raw Qdrant Search Results for Related Questions:", {
            totalResults: searchResult.length,
            topResults: searchResult.slice(0, 5).map((hit, index) => ({
               rank: index + 1,
               score: hit.score,
               contentPreview: hit.payload.content?.substring(0, 100) + "...",
               meta: hit.payload.meta,
            })),
         });

         // Since your scores are low, use position-based filtering first
         const SKIP_COUNT = 2; // Skip first 2 (most similar to query)
         const TAKE_COUNT = 12; // Take more to have enough after deduplication

         const initialResults = searchResult.slice(SKIP_COUNT, SKIP_COUNT + TAKE_COUNT).map((hit) => ({
            question: hit.payload.content || hit.payload.question || "",
            score: hit.score,
            answer: hit.payload.answer || hit.payload.content || "",
            meta: hit.payload.meta || {},
         }));

         // Remove duplicates based on question content (deduplication)
         const seenQuestions = new Set();
         const uniqueResults = [];

         for (const result of initialResults) {
            // Create a clean version of the question for comparison
            const cleanQuestion = result.question.toLowerCase().replace(/\s+/g, " ").trim();

            if (!seenQuestions.has(cleanQuestion)) {
               seenQuestions.add(cleanQuestion);
               uniqueResults.push(result);
            }
         }

         // Take only the first 6 unique results
         const finalResults = uniqueResults.slice(0, 6);

         console.log("✅ Related Questions Found:", {
            originalQuery: query,
            skipCount: SKIP_COUNT,
            takeCount: TAKE_COUNT,
            beforeDeduplication: initialResults.length,
            afterDeduplication: finalResults.length,
            relatedQuestions: finalResults.map((r) => ({
               question: r.question.substring(0, 80) + "...",
               score: r.score,
            })),
         });

         return {
            success: true,
            query: query,
            relatedQuestions: finalResults,
            allResults: searchResult,
         };
      } catch (error) {
         console.error("Error searching for related questions:", error);
         return {
            success: false,
            error: error.message,
         };
      }
   }
}

module.exports = RelatedQuestions;
