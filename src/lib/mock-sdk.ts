export const RunAnywhere = {
  initialize: async () => {
    return new Promise((resolve) => setTimeout(resolve, 500));
  },
  
  downloadModel: async function* (modelId: string) {
    for (let i = 10; i <= 100; i += 15) {
      await new Promise(r => setTimeout(r, 200));
      yield { progress: i / 100 };
    }
  },

  loadModel: async (modelId: string) => {
    return new Promise((resolve) => setTimeout(resolve, 1000));
  },

  chat: async function* ({ messages }: any) {
    const mockResponse = "I can see the math problem in your image. It looks like a quadratic equation: x² - 5x + 6 = 0.\n\nHere is the step-by-step solution:\n1. We need to find two numbers that multiply to 6 and add to -5.\n2. Those numbers are -2 and -3.\n3. So, we can factor the equation as (x - 2)(x - 3) = 0.\n4. Therefore, the solutions are x = 2 and x = 3.";
    
    const words = mockResponse.split(" ");
    for (const word of words) {
      await new Promise(r => setTimeout(r, 50)); // Simulate WebGPU token generation time
      yield word + " ";
    }
  }
};